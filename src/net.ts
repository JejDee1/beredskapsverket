// Sambandsnätets simulator: bärare, länkar och MeshCore-liknande routing.
//
// Förenklad men trogen modell av MeshCore (https://github.com/meshcore-dev/MeshCore):
//  * FLOOD: avsändaren sänder med tom väg. Varje repeater som hör paketet första gången
//    lägger till sin kod i vägen och sänder vidare efter en slumpad fördröjning.
//    Dubbletter (samma paket-id) kastas. Max antal hopp begränsar spridningen.
//  * Mottagaren får det först anlända exemplaret och lär sig den omvända vägen.
//    Den skickar en PATH-retur (som flood) med vägen och kvittens till avsändaren.
//  * DIRECT: avsändaren lägger hela vägen i paketet. Varje repeater kollar om den står
//    först i vägen, tar bort sig själv och skickar vidare. Andra noder ignorerar paketet.
//  * Uteblir kvittens görs nya försök längs vägen. Efter N misslyckade försök nollställs
//    vägen och paketet skickas som flood igen, så att en ny väg kan hittas.
//  * Klienter (companion) vidarebefordrar aldrig, bara repeatrar gör det.
// Till skillnad från MeshCore har varje länk flera bärare (IP, LoRa, VHF/UHF-packet, HF).

import { BEARERS, BEARER_LIST, BearerId, ModemConfig, NetNode, effektivBitrate, modemBarare } from "./model";

export type Policy = "fore" | "till" | "undvik" | "forb";
export const POLICY_NAMN: Record<Policy, string> = { fore: "Föredra", till: "Tillåt", undvik: "Undvik", forb: "Förbjud" };
export type Preset = "auto" | "radio" | "undvikhf" | "ip";
export const PRESET_NAMN: Record<Preset, string> = { auto: "Automatiskt", radio: "Endast radio", undvikhf: "Undvik HF", ip: "Endast IP" };

export interface NetFel {
  internetNere: boolean; mobilNere: boolean;
  storning: Record<BearerId, number>; // 0..1
  sparradeLankar: string[];           // "A|B" (sorterat)
  sparradeNoder: string[];            // routing använder inte noden
  stromAvbrott?: string[];            // elnätsområden utan ström (Mölndal Energi, schematiskt)
}
export interface NetInst { bararPolicy: Record<BearerId, Policy>; maxHopp: number; directForsok: number; floodForsok: number; lastFallback: boolean; hastighet: number; }
export interface RouteEntry { vag: string[]; kalla: "flood" | "advert" | "manuell"; last: boolean; tid: number; anvand: number; }
export type MsgTyp = "AO" | "LR" | "TX" | "KV";
export type MsgStatus = "köad" | "sänds" | "levererad" | "kvitterad" | "misslyckad";
export interface Hop { fran: string; till: string; barare: BearerId; modem: string; start: number; slut: number; ok: boolean; kind: PaketKind; lage: Lage; forsok: number; }
export interface Attempt { nr: number; lage: Lage; vag?: string[]; start: number; pid: string; utfall?: "ack" | "timeout"; }
export interface NetMsg {
  id: string; typ: MsgTyp; fran: string; till: string; text: string; kodad: string; bytes: number;
  skapad: number; status: MsgStatus; levererad?: number; kvitterad?: number; anmarkning?: string;
  forsok: Attempt[]; hopp: Hop[]; preset: Preset; manuellVag?: string[]; maxHopp: number; ref?: string; dubbletter: number;
  levVag?: string[];
}
export type PaketKind = "DATA" | "ACK" | "PATH" | "ADVERT";
export type Lage = "FLOOD" | "DIRECT";
export interface Overforing { id: string; fran: string; till: string; barare: BearerId; start: number; slut: number; ok: boolean; kind: PaketKind; lage: Lage; }
export interface NetState { noder: NetNode[]; fel: NetFel; inst: NetInst; rutter: Record<string, Record<string, RouteEntry>>; meddelanden: NetMsg[]; simMs: number; }

interface Paket {
  pid: string; kind: PaketKind; lage: Lage; src: string; dst: string | null;
  vag: string[];        // FLOOD: ackumulerad väg. DIRECT: återstående repeatrar.
  fullVag: string[];    // DIRECT: hela vägen (för kvittens tillbaka)
  retVag?: string[];    // PATH: vägen som DATA tog (avsändaren lär sig den)
  bytes: number; msgId?: string; forsok: number; preset: Preset; maxHopp: number;
}
type Ev =
  | { t: number; typ: "rx"; nod: string; p: Paket; fran: string; barare: BearerId }
  | { t: number; typ: "tx"; nod: string; p: Paket; foreg?: string }
  | { t: number; typ: "timeout"; msgId: string; nr: number };

export interface Lank { a: string; b: string; barare: BearerId; kval: number; km: number; modemA: ModemConfig; modemB: ModemConfig; bps: number; }

export interface NetHooks {
  logg: (text: string) => void;
  levererad: (m: NetMsg) => void;
  kvitterad: (m: NetMsg) => void;
  misslyckad: (m: NetMsg) => void;
}

export function lankNyckel(a: string, b: string) { return a < b ? a + "|" + b : b + "|" + a; }

export function avstand(a: NetNode, b: NetNode) {
  if (a.fjarranKm || b.fjarranKm) return Math.max(a.fjarranKm ?? 0, b.fjarranKm ?? 0);
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function aktivaModem(n: NetNode, s: NetState): ModemConfig[] {
  return n.modem.filter((m) => {
    if (!m.aktiv) return false;
    if (m.typ === "ip") {
      // Elavbrott i nodens område: fast IP faller utan reservkraft, mobil IP faller (basstationer antas sakna uthållig reservkraft).
      // Radiomodem antas gå på batteri.
      const utanStrom = !!n.omrade && (s.fel.stromAvbrott ?? []).includes(n.omrade);
      if (m.ipNat === "mobil") return !s.fel.mobilNere && !utanStrom;
      return !s.fel.internetNere && !(utanStrom && !n.reservkraft);
    }
    return true;
  });
}

/** Alla fungerande länkar mellan två noder (en per bärare). */
export function lankarMellan(s: NetState, a: NetNode, b: NetNode): Lank[] {
  if (!a.igang || !b.igang || a.id === b.id) return [];
  if (s.fel.sparradeLankar.includes(lankNyckel(a.id, b.id))) return [];
  const km = avstand(a, b);
  const ma = aktivaModem(a, s), mb = aktivaModem(b, s);
  const ut: Lank[] = [];
  for (const bid of BEARER_LIST) {
    const x = ma.find((m) => modemBarare(m) === bid), y = mb.find((m) => modemBarare(m) === bid);
    if (!x || !y) continue;
    const def = BEARERS[bid];
    if (km > def.rackviddKm) continue;
    const rel = def.rackviddKm === Infinity ? 0 : km / def.rackviddKm;
    const kval = def.tillforlitlighet * (1 - 0.5 * Math.pow(rel, 8)) * (1 - (s.fel.storning[bid] ?? 0));
    if (kval <= 0.02) continue;
    ut.push({ a: a.id, b: b.id, barare: bid, kval, km, modemA: x, modemB: y, bps: Math.min(effektivBitrate(x), effektivBitrate(y)) });
  }
  return ut;
}

export function allaLankar(s: NetState): Lank[] {
  const ut: Lank[] = [];
  for (let i = 0; i < s.noder.length; i++) for (let j = i + 1; j < s.noder.length; j++) ut.push(...lankarMellan(s, s.noder[i], s.noder[j]));
  return ut;
}

export function sandtid(bytes: number, barare: BearerId, bps: number) {
  const d = BEARERS[barare];
  const frag = Math.max(1, Math.ceil(bytes / d.mtu));
  const overhead = 24 * frag; // ramhuvud, adresser, CRC
  return d.latensMs + frag * d.txDelayMs + ((bytes + overhead) * 8 / bps) * 1000;
}

export function effektivPolicy(s: NetState, preset: Preset): Record<BearerId, Policy> {
  const p = { ...s.inst.bararPolicy };
  for (const b of BEARER_LIST) {
    if (preset === "radio" && b === "IP") p[b] = "forb";
    if (preset === "ip" && b !== "IP") p[b] = "forb";
    if (preset === "undvikhf" && BEARERS[b].hf && p[b] !== "forb") p[b] = "undvik";
  }
  return p;
}
const RANG: Record<Policy, number> = { fore: 0, till: 1, undvik: 2, forb: 9 };

/** Väljer bästa bärare för ett direkt hopp. */
export function valjLank(lankar: Lank[], pol: Record<BearerId, Policy>, bytes: number): Lank | undefined {
  const ok = lankar.filter((l) => pol[l.barare] !== "forb");
  ok.sort((x, y) => (RANG[pol[x.barare]] - RANG[pol[y.barare]]) || (sandtid(bytes, x.barare, x.bps) / x.kval - sandtid(bytes, y.barare, y.bps) / y.kval));
  return ok[0];
}

/** Snabbaste vägen enligt "facit" (används bara för att uppskatta tidsgränser och i hjälpvyn). */
export function snabbasteVag(s: NetState, fran: string, till: string, preset: Preset, bytes = 120): { vag: string[]; ms: number } | null {
  const pol = effektivPolicy(s, preset);
  const dist = new Map<string, number>([[fran, 0]]), prev = new Map<string, string>();
  const kvar = new Set(s.noder.filter((n) => n.igang).map((n) => n.id));
  const byId = new Map(s.noder.map((n) => [n.id, n]));
  while (kvar.size) {
    let u: string | null = null, best = Infinity;
    for (const k of kvar) { const d = dist.get(k) ?? Infinity; if (d < best) { best = d; u = k; } }
    if (u === null) break;
    kvar.delete(u);
    if (u === till) break;
    const nu = byId.get(u)!;
    if (u !== fran && (!nu.repeterar || s.fel.sparradeNoder.includes(u))) continue;
    for (const k of kvar) {
      const l = valjLank(lankarMellan(s, nu, byId.get(k)!), pol, bytes);
      if (!l) continue;
      const w = sandtid(bytes, l.barare, l.bps) / l.kval;
      if (best + w < (dist.get(k) ?? Infinity)) { dist.set(k, best + w); prev.set(k, u); }
    }
  }
  if (!dist.has(till)) return null;
  const vag: string[] = []; let c = till;
  while (c !== fran) { c = prev.get(c)!; if (c !== fran) vag.unshift(c); }
  return { vag, ms: dist.get(till)! };
}

function mulberry(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export class Natverk {
  ko: Ev[] = [];
  sett = new Map<string, Set<string>>();
  upptagen = new Map<string, number>();
  overforingar: Overforing[] = [];
  rng: () => number;
  private seq = 0;
  constructor(public s: () => NetState, public hooks: NetHooks, seed = Date.now() & 0xffff) { this.rng = mulberry(seed); }

  private nod(id: string) { return this.s().noder.find((n) => n.id === id)!; }
  private kod(id: string | null) { return id ? (this.s().noder.find((n) => n.id === id)?.kod ?? id) : "*"; }
  vagText(v: string[]) { return v.length ? v.map((x) => this.kod(x)).join(" → ") : "(direkt granne)"; }
  private nyPid() { return "p" + (++this.seq).toString(36) + Math.floor(this.rng() * 1e6).toString(36); }
  private schema(e: Ev) { let i = this.ko.length; while (i > 0 && this.ko[i - 1].t > e.t) i--; this.ko.splice(i, 0, e); }
  private msg(id?: string) { return id ? this.s().meddelanden.find((m) => m.id === id) : undefined; }

  /** Kör simuleringen fram till tiden t (ms). */
  korTill(t: number) {
    const s = this.s();
    while (this.ko.length && this.ko[0].t <= t) {
      const e = this.ko.shift()!;
      s.simMs = Math.max(s.simMs, e.t);
      if (e.typ === "rx") this.mottag(e.nod, e.p, e.fran, e.barare);
      else if (e.typ === "tx") this.sand(e.nod, e.p, e.foreg);
      else this.tidsgrans(e.msgId, e.nr);
    }
    s.simMs = Math.max(s.simMs, t);
    const grans = s.simMs - 2500;
    if (this.overforingar.length > 400 || (this.overforingar[0] && this.overforingar[0].slut < grans)) this.overforingar = this.overforingar.filter((o) => o.slut >= grans);
  }
  harAktivitet() { return this.ko.length > 0; }

  /** Startar sändning av ett applikationsmeddelande. */
  skicka(m: NetMsg) {
    m.status = "sänds";
    this.nyttForsok(m);
  }

  private nyttForsok(m: NetMsg) {
    const s = this.s();
    const nr = m.forsok.length + 1;
    const direkt = m.forsok.filter((f) => f.lage === "DIRECT").length;
    const flood = m.forsok.filter((f) => f.lage === "FLOOD").length;
    const rutt = s.rutter[m.fran]?.[m.till];
    let lage: Lage = "FLOOD"; let vag: string[] | undefined;
    const manuell = m.manuellVag ?? (rutt?.last ? rutt.vag : undefined);
    if (manuell && direkt < s.inst.directForsok) { lage = "DIRECT"; vag = manuell; }
    else if (manuell && !s.inst.lastFallback) { this.misslyckas(m, "Den låsta/manuella vägen fungerar inte och reserv-flood är avstängd."); return; }
    else if (!manuell && rutt && direkt < s.inst.directForsok) { lage = "DIRECT"; vag = rutt.vag; rutt.anvand++; }
    else if (flood >= s.inst.floodForsok) { this.misslyckas(m, "Ingen kvittens efter alla försök."); return; }
    if (!manuell && rutt && lage === "FLOOD" && direkt >= s.inst.directForsok && !rutt.last) {
      delete s.rutter[m.fran][m.till];
      this.hooks.logg("NÄT: Vägen " + this.kod(m.fran) + "→" + this.kod(m.till) + " (" + this.vagText(rutt.vag) + ") gav ingen kvittens efter " + direkt + " försök. Vägen nollställs och meddelandet skickas som flood för att hitta en ny väg.");
    }
    const pid = this.nyPid();
    m.forsok.push({ nr, lage, vag, start: s.simMs, pid });
    const p: Paket = { pid, kind: "DATA", lage, src: m.fran, dst: m.till, vag: lage === "DIRECT" ? [...vag!] : [], fullVag: vag ? [...vag] : [], bytes: m.bytes, msgId: m.id, forsok: nr, preset: m.preset, maxHopp: m.maxHopp };
    this.hooks.logg("NÄT: " + m.typ + " " + (m.ref ?? m.id) + " " + this.kod(m.fran) + "→" + this.kod(m.till) + " försök " + nr + " som " + lage + (vag ? " via " + this.vagText(vag) : "") + ".");
    this.markSett(m.fran, pid);
    this.sand(m.fran, p);
    const est = snabbasteVag(s, m.fran, m.till, m.preset, m.bytes);
    const enkel = est ? est.ms : 15000;
    const tg = Math.min(180000, enkel * 2.4 + 4000 + (lage === "FLOOD" ? m.maxHopp * 450 : 0));
    this.schema({ t: s.simMs + tg, typ: "timeout", msgId: m.id, nr });
  }

  private misslyckas(m: NetMsg, varfor: string) {
    if (m.status === "levererad") { m.anmarkning = "Levererad men ingen kvittens kom tillbaka. " + varfor; this.hooks.logg("NÄT: " + (m.ref ?? m.id) + " levererades men kvittensen kom aldrig fram."); return; }
    m.status = "misslyckad"; m.anmarkning = varfor;
    this.hooks.logg("NÄT: " + (m.ref ?? m.id) + " till " + this.kod(m.till) + " MISSLYCKADES. " + varfor);
    this.hooks.misslyckad(m);
  }

  private tidsgrans(msgId: string, nr: number) {
    const m = this.msg(msgId);
    if (!m || m.status === "kvitterad" || m.status === "misslyckad") return;
    const f = m.forsok.find((x) => x.nr === nr);
    if (!f || f.utfall || m.forsok.length !== nr) return;
    f.utfall = "timeout";
    this.hooks.logg("NÄT: Ingen kvittens på " + (m.ref ?? m.id) + " försök " + nr + " (" + f.lage + "). Försöker igen.");
    this.nyttForsok(m);
  }

  private markSett(nod: string, pid: string) { let x = this.sett.get(nod); if (!x) this.sett.set(nod, (x = new Set())); if (x.has(pid)) return false; x.add(pid); return true; }

  private sand(fran: string, p: Paket, foreg?: string) {
    const s = this.s();
    const n = this.nod(fran);
    if (!n?.igang) return;
    const pol = effektivPolicy(s, p.preset);
    if (p.lage === "FLOOD") {
      const per = new Map<BearerId, Lank[]>();
      for (const o of s.noder) {
        if (o.id === fran || o.id === foreg || p.vag.includes(o.id) || o.id === p.src) continue;
        for (const l of lankarMellan(s, n, o)) if (pol[l.barare] !== "forb") { const a = per.get(l.barare) ?? []; a.push(l); per.set(l.barare, a); }
      }
      for (const [b, ls] of per) {
        const def = BEARERS[b];
        const fordr = 30 + this.rng() * 350 + (pol[b] === "undvik" ? 4000 : 0);
        const key = fran + "|" + b;
        let start = Math.max(s.simMs + fordr, this.upptagen.get(key) ?? 0);
        if (b === "IP") {
          // IP-sessioner går parallellt.
          for (const l of ls) this.overforArq(l, p, start, fran);
        } else if (def.arq) {
          for (const l of ls) { const slut = this.overforArq(l, p, start, fran); start = slut; }
          this.upptagen.set(key, start);
        } else {
          const bps = Math.min(...ls.map((l) => l.bps));
          const slut = start + sandtid(p.bytes, b, bps);
          this.upptagen.set(key, slut);
          for (const l of ls) this.registrera(l, p, start, slut, this.rng() < l.kval, fran);
        }
      }
    } else {
      const nasta = p.vag[0] ?? p.dst!;
      const mal = this.nod(nasta);
      const l = mal ? valjLank(lankarMellan(s, n, mal), pol, p.bytes) : undefined;
      if (!l && mal) {
        // Avsändaren vet inte om grannen är utslagen eller om bandet är stört. Finns länken
        // "på papperet" (modem och räckvidd) sänds paketet ändå – och går förlorat.
        const tankt = valjLank(lankarMellan({ ...s, fel: { ...s.fel, storning: { IP: 0, LORA: 0, PKT1200: 0, PKT9600: 0, HF300: 0, VARAHF: 0, VARAFM: 0 } } }, n, { ...mal, igang: true }), pol, p.bytes);
        if (tankt) {
          const key = fran + "|" + tankt.barare;
          const start = Math.max(s.simMs + 20 + this.rng() * 60, this.upptagen.get(key) ?? 0);
          const slut = start + sandtid(p.bytes, tankt.barare, tankt.bps);
          this.upptagen.set(key, slut);
          this.registrera(tankt, p, start, slut, false, fran);
          return;
        }
      }
      if (!l) {
        this.hooks.logg("NÄT: " + this.kod(fran) + " har ingen fungerande länk till " + this.kod(nasta) + " för " + p.kind + " (DIRECT). Paketet tappas.");
        // Avsändaren märker direkt att första hoppet saknas och behöver inte vänta ut tidsgränsen.
        if (fran === p.src && p.kind === "DATA" && p.msgId) this.schema({ t: s.simMs + 300, typ: "timeout", msgId: p.msgId, nr: p.forsok });
        return;
      }
      const key = fran + "|" + l.barare;
      const start = Math.max(s.simMs + 20 + this.rng() * 60, this.upptagen.get(key) ?? 0);
      if (BEARERS[l.barare].arq) this.upptagen.set(key, this.overforArq(l, p, start, fran));
      else { const slut = start + sandtid(p.bytes, l.barare, l.bps); this.upptagen.set(key, slut); this.registrera(l, p, start, slut, this.rng() < l.kval, fran); }
    }
  }

  /** ARQ-bärare (VARA, IP): upp till 3 sändningar per länk innan den ger upp. */
  private overforArq(l: Lank, p: Paket, start: number, fran: string) {
    let t = start;
    for (let i = 0; i < 3; i++) {
      const slut = t + sandtid(p.bytes, l.barare, l.bps);
      const ok = this.rng() < l.kval;
      this.registrera(l, p, t, slut, ok, fran, i + 1);
      t = slut + 200;
      if (ok) break;
    }
    return t;
  }

  private registrera(l: Lank, p: Paket, start: number, slut: number, ok: boolean, fran: string, arqForsok = 1) {
    const till = l.a === fran ? l.b : l.a;
    const modem = l.a === fran ? l.modemA : l.modemB;
    this.overforingar.push({ id: p.pid + till + start, fran, till, barare: l.barare, start, slut, ok, kind: p.kind, lage: p.lage });
    const m = this.msg(p.msgId);
    if (m && m.hopp.length < 400) m.hopp.push({ fran, till, barare: l.barare, modem: modem.typ, start, slut, ok, kind: p.kind, lage: p.lage, forsok: p.forsok });
    if (ok && (!BEARERS[l.barare].arq || true)) {
      // Vid ARQ registreras bara det lyckade försöket som mottaget.
      this.schema({ t: slut, typ: "rx", nod: till, p: { ...p, vag: [...p.vag] }, fran, barare: l.barare });
    }
    void arqForsok;
  }

  private mottag(nodId: string, p: Paket, fran: string, barare: BearerId) {
    const s = this.s();
    const n = this.nod(nodId);
    if (!n?.igang) return;
    if (p.lage === "DIRECT") {
      const forvantad = p.vag[0] ?? p.dst;
      if (forvantad !== nodId) return; // inte nästa hopp
    }
    if (!this.markSett(nodId, p.pid)) { const m = this.msg(p.msgId); if (m && p.kind === "DATA") m.dubbletter++; return; }
    void barare;
    const arMal = p.dst === nodId;
    if (p.kind === "ADVERT") {
      this.lar(nodId, p.src, [...p.vag].reverse(), "advert");
    }
    if (arMal) { this.levereraLokalt(nodId, p); return; }
    // vidarebefordran
    if (!n.repeterar || s.fel.sparradeNoder.includes(nodId)) return;
    if (p.lage === "FLOOD") {
      if (p.vag.length >= p.maxHopp) return;
      const ny: Paket = { ...p, vag: [...p.vag, nodId] };
      this.schema({ t: s.simMs, typ: "tx", nod: nodId, p: ny, foreg: fran });
    } else {
      const ny: Paket = { ...p, vag: p.vag.slice(1) };
      this.schema({ t: s.simMs, typ: "tx", nod: nodId, p: ny, foreg: fran });
    }
  }

  private lar(nod: string, mal: string, vag: string[], kalla: RouteEntry["kalla"]) {
    const s = this.s();
    if (nod === mal) return;
    const t = (s.rutter[nod] ??= {});
    const gammal = t[mal];
    if (gammal?.last) return;
    const nyText = vag.join(",");
    t[mal] = { vag, kalla, last: false, tid: s.simMs, anvand: gammal?.anvand ?? 0 };
    if (kalla !== "advert" && (!gammal || gammal.vag.join(",") !== nyText)) this.hooks.logg("NÄT: " + this.kod(nod) + " lärde sig väg till " + this.kod(mal) + ": " + this.vagText(vag) + " (" + kalla + ").");
  }

  private levereraLokalt(nodId: string, p: Paket) {
    const s = this.s();
    const m = this.msg(p.msgId);
    if (p.kind === "DATA" && m) {
      if (!m.levererad) {
        m.levererad = s.simMs; m.levVag = p.lage === "FLOOD" ? [...p.vag] : [...p.fullVag];
        if (m.status !== "kvitterad") m.status = "levererad";
        this.hooks.logg("NÄT: " + (m.ref ?? m.id) + " LEVERERAD till " + this.kod(nodId) + " via " + this.vagText(m.levVag) + " (" + p.lage + ").");
        this.hooks.levererad(m);
      }
      if (p.lage === "FLOOD") {
        this.lar(nodId, p.src, [...p.vag].reverse(), "flood");
        const pid = this.nyPid(); this.markSett(nodId, pid);
        const ret: Paket = { pid, kind: "PATH", lage: "FLOOD", src: nodId, dst: p.src, vag: [], fullVag: [], retVag: [...p.vag], bytes: 22 + p.vag.length, msgId: p.msgId, forsok: p.forsok, preset: p.preset, maxHopp: p.maxHopp };
        this.schema({ t: s.simMs + 200, typ: "tx", nod: nodId, p: ret });
      } else {
        const back = [...p.fullVag].reverse();
        const pid = this.nyPid(); this.markSett(nodId, pid);
        const ack: Paket = { pid, kind: "ACK", lage: "DIRECT", src: nodId, dst: p.src, vag: back, fullVag: back, bytes: 12, msgId: p.msgId, forsok: p.forsok, preset: p.preset, maxHopp: p.maxHopp };
        this.schema({ t: s.simMs + 200, typ: "tx", nod: nodId, p: ack });
      }
    } else if ((p.kind === "PATH" || p.kind === "ACK") && m) {
      if (p.kind === "PATH" && p.retVag) this.lar(nodId, p.dst === nodId ? m.till : p.src, p.retVag, "flood");
      const f = m.forsok.find((x) => x.nr === p.forsok);
      if (f && !f.utfall) f.utfall = "ack";
      if (m.status !== "kvitterad" && m.status !== "misslyckad") {
        m.status = "kvitterad"; m.kvitterad = s.simMs;
        if (!m.levererad) m.levererad = s.simMs;
        this.hooks.logg("NÄT: Kvittens på " + (m.ref ?? m.id) + " mottagen hos " + this.kod(nodId) + " (" + p.kind + ", försök " + p.forsok + ").");
        this.hooks.kvitterad(m);
      }
    }
  }

  /** Skickar en advert (flood) från en nod så att andra lär sig vägen dit. */
  advert(nodId: string) {
    const s = this.s();
    const pid = this.nyPid(); this.markSett(nodId, pid);
    const p: Paket = { pid, kind: "ADVERT", lage: "FLOOD", src: nodId, dst: null, vag: [], fullVag: [], bytes: 60, forsok: 1, preset: "auto", maxHopp: Math.min(8, s.inst.maxHopp) };
    this.schema({ t: s.simMs + this.rng() * 1500, typ: "tx", nod: nodId, p });
  }

  rensa() { this.ko = []; this.sett.clear(); this.upptagen.clear(); this.overforingar = []; }
}
