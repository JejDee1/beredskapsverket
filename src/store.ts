// Applikationens tillstånd, åtgärder och lagring i webbläsaren (localStorage).
import { useSyncExternalStore } from "react";
import type { Arbetsorder, AOStatus, LoggKat, LoggPost, Prio, Resurs, Roll, Trygghetspunkt, ModemConfig, ModemTyp, BearerId } from "./model";
import { ROLL_NAMN, BEARERS } from "./model";
import { Natverk, NetMsg, NetState, MsgTyp, Preset, Policy, lankNyckel } from "./net";
import { startFel, startInst, startNoder, startOrdrar, startResurser, startTP, nyttModem } from "./scenario";
import { koda, dtg, byteLangd } from "./codec";
import { startVinter, VinterMotor, VinterState, Begaran } from "./vinter";

export const VERSION = "0.3";
const NYCKEL = "beredskapsverket-sim-v1";
export const KL = "KH"; // krisledningens nod

export interface AppState {
  ver: number; startTid: number; net: NetState; resurser: Resurs[]; ordrar: Arbetsorder[]; tp: Trygghetspunkt[];
  logg: LoggPost[]; roll: Roll; rollEnhet: string; rollTp: string; msgSeq: number; vinter: VinterState;
}

function fnv(s: string) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, "0"); }

export function nyttState(): AppState {
  const startTid = Math.floor(Date.now() / 60000) * 60000;
  const s: AppState = {
    ver: 2, startTid,
    net: { noder: startNoder(), fel: startFel(), inst: startInst(), rutter: {}, meddelanden: [], simMs: 0 },
    resurser: startResurser(), ordrar: startOrdrar(startTid), tp: startTP(), logg: [], roll: "stab", rollEnhet: "v1", rollTp: "tp1", msgSeq: 0, vinter: startVinter(),
  };
  return s;
}

type Lyssnare = () => void;

export class Store {
  s: AppState;
  net: Natverk;
  vm: VinterMotor;
  private lyss = new Set<Lyssnare>();
  private rev = 0;
  private smutsig = false;
  private timer?: number;
  private senast = 0;

  constructor() {
    this.s = this.ladda() ?? nyttState();
    this.net = this.skapaNat();
    this.vm = this.skapaVinter();
    if (!this.s.logg.length) this.logg("SYSTEM", "Övning startad: Mölndals stad vinter (övning – platser och fordon är exempel, inte Mölndals stads verkliga planering). Simulator v" + VERSION + ".");
  }

  private skapaVinter() {
    return new VinterMotor(() => this.s.vinter, {
      logg: (k, t, a) => this.logg(k, t, a),
      resurser: () => this.s.resurser,
      tp: () => this.s.tp,
      nod: (id) => this.nod(id),
      skapaVinterAO: (o) => { const ao = this.skapaAO(o, "Driftledning vinter"); this.skickaAO(ao.id, {}, "Driftledning vinter"); return ao.id; },
      aoStatus: (id, st, av) => this.faltStatus(id, st, av),
      skickaText: (fran, till, text, ref, prio) => this.skickaMeddelande({ typ: "TX", fran, till, text, ref, prio }).id,
      msgStatus: (id) => this.s.net.meddelanden.find((m) => m.id === id)?.status,
      syncStrom: (a) => { this.s.net.fel.stromAvbrott = a; this.andrat(); },
    });
  }

  private skapaNat() {
    return new Natverk(() => this.s.net, {
      logg: (t) => this.logg("NÄT", t.replace(/^NÄT: /, ""), "Sambandsnät"),
      levererad: (m) => this.vidLeverans(m),
      kvitterad: (m) => this.vidKvittens(m),
      misslyckad: () => {},
    });
  }

  private ladda(): AppState | null {
    try {
      const r = localStorage.getItem(NYCKEL); if (!r) return null;
      const s = JSON.parse(r) as AppState; if (s.ver !== 2 || !s.vinter) return null;
      for (const m of s.net.meddelanden) if (m.status === "sänds" || m.status === "köad") { m.status = "misslyckad"; m.anmarkning = "Avbruten när sidan laddades om."; }
      return s;
    } catch { return null; }
  }
  spara() { try { localStorage.setItem(NYCKEL, JSON.stringify(this.s)); } catch { /* full eller blockerad */ } this.smutsig = false; }

  prenumerera = (l: Lyssnare) => { this.lyss.add(l); return () => this.lyss.delete(l); };
  version = () => this.rev;
  andrat() { this.rev++; this.smutsig = true; for (const l of this.lyss) l(); }

  start() {
    if (this.timer) return;
    this.senast = performance.now();
    let sparTick = 0, klocka = 0;
    this.timer = setInterval(() => {
      const nu = performance.now();
      const dt = Math.min(250, nu - this.senast); this.senast = nu;
      const v = this.s.net.inst.hastighet;
      const aktiv = this.net.harAktivitet() || this.net.overforingar.length > 0;
      this.net.korTill(this.s.net.simMs + dt * v);
      const vi = this.s.vinter;
      if (vi.spelar && !vi.slut) { this.vm.kor((dt / 1000) * vi.tempo); this.andrat(); }
      klocka += dt;
      if (aktiv || klocka > 1000) { klocka = 0; this.andrat(); }
      sparTick += dt;
      if (sparTick > 2000 && this.smutsig) { sparTick = 0; this.spara(); }
    }, 50) as unknown as number;
    addEventListener("beforeunload", () => this.spara());
  }

  nu() { return this.s.startTid + this.s.net.simMs; }
  aktor() { const s = this.s; if (s.roll === "falt") return this.resurs(s.rollEnhet)?.enhet ?? "Fält"; if (s.roll === "tp") return "TP " + (this.s.tp.find((t) => t.id === s.rollTp)?.namn ?? ""); return ROLL_NAMN[s.roll]; }
  resurs(id: string) { return this.s.resurser.find((r) => r.id === id); }
  nod(id: string) { return this.s.net.noder.find((n) => n.id === id); }

  logg(kat: LoggKat, text: string, aktor = this.aktor()) {
    const L = this.s.logg; const prev = L.length ? L[L.length - 1].hash : "00000000";
    const nr = L.length ? L[L.length - 1].nr + 1 : 1;
    const tid = this.nu();
    L.push({ nr, tid, simMs: this.s.net.simMs, kat, aktor, text, hash: fnv(prev + nr + tid + kat + aktor + text) });
    if (L.length > 3000) L.splice(0, L.length - 3000);
    this.andrat();
  }

  // ---------- Sambandsnät: meddelanden ----------
  skickaMeddelande(o: { typ: MsgTyp; fran: string; till: string; text: string; ref?: string; prio?: Prio; preset?: Preset; manuellVag?: string[]; maxHopp?: number; data?: Record<string, unknown> }) {
    const s = this.s;
    const id = "M" + (++s.msgSeq).toString().padStart(4, "0");
    const ref = o.ref ?? id;
    const fk = this.nod(o.fran)?.kod ?? o.fran, tk = this.nod(o.till)?.kod ?? o.till;
    const kodad = koda({ typ: o.typ, ref: ref.replace(/^AO-/, ""), prio: o.prio ?? 3, fran: fk, till: tk, dtg: dtg(s.net.simMs, s.startTid), text: o.text });
    const m: NetMsg & { data?: Record<string, unknown> } = {
      id, typ: o.typ, fran: o.fran, till: o.till, text: o.text, kodad, bytes: byteLangd(kodad), skapad: s.net.simMs, status: "köad",
      forsok: [], hopp: [], preset: o.preset ?? "auto", manuellVag: o.manuellVag && o.manuellVag.length ? o.manuellVag : undefined,
      maxHopp: o.maxHopp ?? s.net.inst.maxHopp, ref, dubbletter: 0, data: o.data,
    } as NetMsg & { data?: Record<string, unknown> };
    s.net.meddelanden.unshift(m);
    if (s.net.meddelanden.length > 150) s.net.meddelanden.length = 150;
    this.net.skicka(m);
    this.andrat();
    return m;
  }

  private vidLeverans(m: NetMsg) {
    const d = (m as NetMsg & { data?: Record<string, unknown> }).data ?? {};
    const via = this.viaText(m);
    if (m.typ === "AO" && d.aoId) {
      const ao = this.s.ordrar.find((a) => a.id === d.aoId);
      if (ao && ao.status === "skickad") this.satt(ao, "mottagen", this.nod(m.till)?.kod ?? m.till, via);
    }
    if (m.typ === "KV" && d.aoId && d.status) {
      const ao = this.s.ordrar.find((a) => a.id === d.aoId);
      if (ao) this.satt(ao, d.status as AOStatus, this.nod(m.fran)?.kod ?? m.fran, via);
    }
    if (m.typ === "LR" && d.tpId) {
      const tp = this.s.tp.find((t) => t.id === d.tpId);
      if (tp) { Object.assign(tp, d.andring as Partial<Trygghetspunkt>); tp.senastRapport = this.nu(); this.logg("TP", "Lägesrapport från TP " + tp.namn + " mottagen i staben via " + via + ".", "Sambandsnät"); }
    }
  }
  private vidKvittens(_m: NetMsg) { this.andrat(); }
  viaText(m: NetMsg) {
    // Bärarna längs den väg som faktiskt levererade meddelandet (inte hela flooden).
    const kedja = [m.fran, ...(m.levVag ?? []), m.till];
    const b: string[] = [];
    for (let i = 0; i < kedja.length - 1; i++) {
      const h = m.hopp.find((x) => x.ok && x.kind === "DATA" && x.fran === kedja[i] && x.till === kedja[i + 1]);
      if (h) b.push(BEARERS[h.barare].kort);
    }
    return b.length ? b.join(" → ") : "-";
  }
  private satt(ao: Arbetsorder, st: AOStatus, av: string, via?: string) {
    ao.status = st; ao.historik.push({ status: st, tid: this.nu(), av, via });
    this.logg("ARBETSORDER", "AO-" + String(ao.nr).padStart(4, "0") + " → " + st + " (" + av + (via ? ", via " + via : "") + ")", av);
  }

  // ---------- Arbetsordrar ----------
  skapaAO(o: { rubrik: string; beskrivning: string; prio: Prio; enhetId: string; plats: string }, av = this.aktor()) {
    const nr = Math.max(0, ...this.s.ordrar.map((a) => a.nr)) + 1;
    const ao: Arbetsorder = { id: "ao" + nr + Math.random().toString(36).slice(2, 5), nr, ...o, status: "skapad", historik: [{ status: "skapad", tid: this.nu(), av }], meddelandeIds: [] };
    this.s.ordrar.unshift(ao);
    this.logg("ARBETSORDER", "AO-" + String(nr).padStart(4, "0") + " skapad: " + o.rubrik + " (prio " + o.prio + ")", av);
    if (this.s.ordrar.length > 300) this.s.ordrar.length = 300;
    return ao;
  }
  skickaAO(aoId: string, opt: { preset?: Preset; manuellVag?: string[]; maxHopp?: number } = {}, av = this.aktor()) {
    const ao = this.s.ordrar.find((a) => a.id === aoId); if (!ao) return;
    const enh = this.resurs(ao.enhetId); if (!enh?.nodId) return;
    const ref = "AO-" + String(ao.nr).padStart(4, "0");
    const m = this.skickaMeddelande({ typ: "AO", fran: KL, till: enh.nodId, text: ao.rubrik + ". " + ao.beskrivning + " Plats: " + ao.plats, ref, prio: ao.prio, ...opt, data: { aoId } });
    ao.meddelandeIds.unshift(m.id);
    if (ao.status === "skapad") this.satt(ao, "skickad", av);
    else this.logg("ARBETSORDER", ref + " skickas igen.");
  }
  faltStatus(aoId: string, st: AOStatus, av?: string) {
    const ao = this.s.ordrar.find((a) => a.id === aoId); if (!ao) return;
    const enh = this.resurs(ao.enhetId); if (!enh?.nodId) return;
    const ref = "AO-" + String(ao.nr).padStart(4, "0");
    const m = this.skickaMeddelande({ typ: "KV", fran: enh.nodId, till: KL, text: ref + " " + st.toUpperCase(), ref: "KV-" + ao.nr, prio: ao.prio, data: { aoId, status: st } });
    ao.meddelandeIds.unshift(m.id);
    this.logg("ARBETSORDER", ref + ": " + (enh.anrop ?? enh.enhet ?? enh.namn) + " rapporterar " + st + " (skickas över sambandsnätet).", av ?? this.aktor());
  }

  // ---------- Trygghetspunkter ----------
  tpRapport(tpId: string, andring: Partial<Trygghetspunkt>) {
    const tp = this.s.tp.find((t) => t.id === tpId); if (!tp) return;
    const text = "TP " + tp.namn + ": " + (andring.oppen ?? tp.oppen) + ", besökare " + (andring.besokare ?? tp.besokare) + "/" + tp.kapacitet + ", reservkraft " + ((andring.reservkraft ?? tp.reservkraft) ? (andring.brandstimmar ?? tp.brandstimmar) + " h" : "nej") + ". Behov: " + ((andring.behov ?? tp.behov).join(", ") || "inga");
    if (tp.nodId === KL) { Object.assign(tp, andring); tp.senastRapport = this.nu(); this.logg("TP", text + " (lokalt i kommunhuset)"); return; }
    this.skickaMeddelande({ typ: "LR", fran: tp.nodId, till: KL, text, ref: "LR-" + tp.id.toUpperCase(), data: { tpId, andring } });
    this.logg("TP", "Lägesrapport skickad från TP " + tp.namn + ".");
  }

  // ---------- Resurser ----------
  resursStatus(id: string, st: Resurs["status"]) { const r = this.resurs(id); if (!r) return; r.status = st; this.logg("RESURS", r.namn + " → " + st); }
  tanka(id: string) { const r = this.resurs(id); if (!r) return; r.brandstimmar = 48; this.logg("RESURS", r.namn + " tankad (48 h)."); }

  // ---------- Fel och routing ----------
  fel(f: "internetNere" | "mobilNere", v: boolean) { this.s.net.fel[f] = v; this.logg("NÄT", (f === "internetNere" ? "Internet (fast)" : "Mobilnätet") + (v ? " NERE" : " återställt") + ".", "Simulator"); }
  storning(b: BearerId, v: number) { this.s.net.fel.storning[b] = v; this.andrat(); }
  storningLogg(b: BearerId) { this.logg("NÄT", "Störning på " + BEARERS[b].namn + ": " + Math.round(this.s.net.fel.storning[b] * 100) + " %.", "Simulator"); }
  vaxlaNod(id: string) { const n = this.nod(id); if (!n) return; n.igang = !n.igang; this.logg("NÄT", n.kod + " " + n.namn + (n.igang ? " är igång igen." : " är UTSLAGEN."), "Simulator"); }
  sparrNod(id: string) { const f = this.s.net.fel; const i = f.sparradeNoder.indexOf(id); if (i >= 0) f.sparradeNoder.splice(i, 1); else f.sparradeNoder.push(id); this.logg("NÄT", (i >= 0 ? "Spärr hävd för " : "Operatören spärrade ") + (this.nod(id)?.kod ?? id) + " för vidarebefordran."); }
  sparrLank(a: string, b: string) { const f = this.s.net.fel; const k = lankNyckel(a, b); const i = f.sparradeLankar.indexOf(k); if (i >= 0) f.sparradeLankar.splice(i, 1); else f.sparradeLankar.push(k); this.logg("NÄT", (i >= 0 ? "Spärr hävd för länk " : "Operatören spärrade länk ") + this.nod(a)?.kod + "–" + this.nod(b)?.kod + "."); }
  policy(b: BearerId, p: Policy) { this.s.net.inst.bararPolicy[b] = p; this.logg("NÄT", "Bärarpolicy " + BEARERS[b].namn + ": " + p + "."); }
  inst<K extends keyof NetState["inst"]>(k: K, v: NetState["inst"][K]) { this.s.net.inst[k] = v; this.andrat(); }
  lasVag(nod: string, mal: string, vag: string[]) {
    (this.s.net.rutter[nod] ??= {})[mal] = { vag, kalla: "manuell", last: true, tid: this.s.net.simMs, anvand: 0 };
    this.logg("NÄT", "Manuell väg låst " + this.nod(nod)?.kod + "→" + this.nod(mal)?.kod + ": " + this.net.vagText(vag) + ".");
  }
  rensaRutt(nod: string, mal?: string) {
    const t = this.s.net.rutter[nod]; if (!t) return;
    if (mal) delete t[mal]; else this.s.net.rutter[nod] = {};
    this.logg("NÄT", "Rutt" + (mal ? " " + this.nod(nod)?.kod + "→" + this.nod(mal)?.kod : "tabell för " + this.nod(nod)?.kod) + " rensad.");
  }
  advertAlla() { for (const n of this.s.net.noder) if (n.igang) this.net.advert(n.id); this.logg("NÄT", "Alla noder skickar advert (flood, max 8 hopp) så att rutttabellerna fylls."); }

  // ---------- Modem ----------
  laggTillModem(nodId: string, typ: ModemTyp) { const n = this.nod(nodId); if (!n) return; const m = nyttModem(typ, "BV" + n.kod + "-" + (n.modem.length + 1), typ === "ip" ? { ipNat: "fast", anrop: "-" } : {}); n.modem.push(m); this.logg("MODEM", n.kod + ": modem tillagt (" + typ + ")."); }
  andraModem(nodId: string, mid: string, a: Partial<ModemConfig>) { const m = this.nod(nodId)?.modem.find((x) => x.id === mid); if (!m) return; Object.assign(m, a); this.andrat(); }
  modemLogg(nodId: string, mid: string) { const m = this.nod(nodId)?.modem.find((x) => x.id === mid); if (m) this.logg("MODEM", this.nod(nodId)?.kod + ": " + m.typ + " " + m.granssnitt + " " + m.adress + " " + m.hastighet + (m.aktiv ? "" : " (inaktiv)") + "."); }
  taBortModem(nodId: string, mid: string) { const n = this.nod(nodId); if (!n) return; n.modem = n.modem.filter((m) => m.id !== mid); this.logg("MODEM", n.kod + ": modem borttaget."); }
  vaxlaRepeater(nodId: string) { const n = this.nod(nodId); if (!n) return; n.repeterar = !n.repeterar; this.logg("NÄT", n.kod + " är nu " + (n.repeterar ? "repeater" : "klient") + "."); }

  // ---------- Vinterövning ----------
  vinterSpela(b: boolean) { const v = this.s.vinter; if (v.slut) return; v.spelar = b; this.logg("SYSTEM", "Vinterövningen " + (b ? "spelas (" + v.tempo + " övningsminuter per sekund)" : "pausad") + " vid " + this.vm.tidText() + ".", "Övningsledning"); }
  vinterTempo(t: number) { this.s.vinter.tempo = t; this.andrat(); }
  vinterSteg(min: number) { this.vm.kor(min); this.andrat(); }
  vinterAuto(k: "autoFordela" | "autoStab", b: boolean) { this.s.vinter[k] = b; this.logg("SYSTEM", (k === "autoFordela" ? "Automatisk fördelning av snöröjning " : "Automatiska stabsbeslut i manuset ") + (b ? "på." : "av."), "Övningsledning"); }
  vinterTilldela(resId: string, strackId: string) { const f = this.vm.fordon(resId); if (f && f.status !== "ledig") this.vinterAterkalla(resId); if (!this.vm.tilldela(resId, strackId)) this.logg("ARBETSORDER", "Kunde inte tilldela – fordonet är inte ledigt.", "Driftledning vinter"); }
  vinterAterkalla(resId: string) {
    const f = this.vm.fordon(resId); if (!f || !f.uppdrag) return;
    const u = f.uppdrag; if (u.strackId) { const x = this.vm.strack(u.strackId); x.tilldelad = undefined; }
    f.uppdrag = undefined; f.status = "ledig";
    this.logg("ARBETSORDER", (this.resurs(resId)?.anrop ?? resId) + " återkallas från " + u.malText + " och kan fördelas om.", "Driftledning vinter");
  }
  vinterRoj(resId: string, gataId: string) { this.vm.rojUppdrag(resId, gataId); this.andrat(); }
  vinterForslag(id: string) { this.vm.utforForslag(id); this.andrat(); }
  vinterBegar(typ: Begaran["typ"]) { this.vm.begar(typ, typ === "hemvarnet" ? "Bandvagn 206 för transporter i svårframkomlig terräng (begäran från staben)" : "mobilt lednings- och sambandsstöd vid elavbrott (avrop från Mölndal Energi)"); this.andrat(); }
  vinterLan(resId: string) { this.vm.begarLan(resId, "Begärt från samverkansvyn"); this.andrat(); }
  vinterLanaUt(resId: string, till: string) { this.vm.lanaUt(resId, till, "Begäran från " + till); this.andrat(); }
  vinterAterlamna(id: string) { this.vm.aterlamna(id); this.andrat(); }
  vinterTP(id: string, oppen: Trygghetspunkt["oppen"]) { this.vm.oppnaTP(id, oppen); this.andrat(); }
  vinterOmstart() {
    this.net.rensa(); this.s = nyttState(); this.net = this.skapaNat();
    this.logg("SYSTEM", "Vinterövningen omstartad från början.", "Övningsledning"); this.spara();
  }

  // ---------- Roll / system ----------
  satRoll(r: Roll) { this.s.roll = r; this.logg("ROLL", "Vy bytt till " + ROLL_NAMN[r] + ".", "Användare"); }
  satRollEnhet(id: string) { this.s.rollEnhet = id; this.andrat(); }
  satRollTp(id: string) { this.s.rollTp = id; this.andrat(); }
  aterstall() {
    this.net.rensa();
    this.s = nyttState();
    this.net = this.skapaNat();
    this.logg("SYSTEM", "Scenariot återställt till startläget.", "Användare");
    this.spara();
  }
}

export const store = new Store();
export function useStore() { useSyncExternalStore(store.prenumerera, store.version); return store; }
