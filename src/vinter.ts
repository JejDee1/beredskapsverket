// Vintermodulen: väder, snöröjning, fordon, elnät (Mölndal Energi, schematiskt), värmestugor,
// begäran om stöd (Hemvärnet, MOLOS), resurslån mellan kommuner och en uppspelbar vinterövning.
// Allt är simulerat. Väderdata, sträckor, elnät och händelser är exempel för övning.
import type { Formaga, LoggKat, Resurs, Trygghetspunkt, NetNode, Prio } from "./model";
import type { MsgStatus } from "./net";
import { km, VAGGEOMETRI } from "./geo";

export type StrackAnsvar = "SS" | "ENT" | "TRV";
export interface Strack {
  id: string; namn: string; prio: Prio; kategori: string; pts: [number, number][]; ansvar: StrackAnsvar; omrade: string; langdKm: number; rutKm: number;
  gc?: boolean; snodjup: number; halka: number; senastPlog?: number; senastSalt?: number; behovSedan?: number; behovTyp?: "plog" | "halka"; tilldelad?: string;
}
export type FStatus = "ledig" | "på väg" | "arbetar" | "tankar" | "vila" | "utlånad" | "ej tillgänglig";
export interface Uppdrag { id: string; typ: "plog" | "salt" | "sand" | "lyft" | "terräng" | "felavhjälpning" | "röjning"; strackId?: string; gataId?: string; fran: [number, number]; mal: [number, number]; malText: string; skapad: number; startArbete: number; klar: number; aoId?: string; behovSedan?: number; prio?: Prio; }
export interface Fordon { resId: string; status: FStatus; uppdrag?: Uppdrag; pos: [number, number]; skiftStart: number; bransle: number; vilaTill?: number; senastRapport?: number; }
/** Ledningsgata (kraftledningsgata) i Mölndal Energis nät – schematiskt exempel för övningen. */
export interface Ledningsgata { id: string; namn: string; omrade: string; pts: [number, number][]; langdKm: number; skada: number; kvarKm: number; status: "hel" | "skadad" | "röjs" | "röjd"; rojtAv: Record<string, number>; }
export interface MolosRapport { min: number; resId: string; till: string; text: string; msgId: string; }
export interface ElOmrade { id: string; namn: string; natstation: string; lon: number; lat: number; rKm: number; kunder: number; sarbara: number; fjv: boolean; avbrott: boolean; avbrottStart?: number; prognos?: number; aterkoppling?: number; lag?: string; totalMin: number; antalAvbrott: number; }
export interface Vader { temp: number; snoCmH: number; vind: number; nederbord: "snö" | "underkylt regn" | "uppehåll"; vagyta: string; halkrisk: "låg" | "medel" | "hög" | "mycket hög"; varning?: string; }
export interface Handelse { id: string; minut: number; rubrik: string; text: string; kommuner: string[]; gemensam: boolean; status: "aktiv" | "avslutad"; lon?: number; lat?: number; slutMin?: number; }
export interface Lan { id: string; resId: string; fran: string; till: string; riktning: "in" | "ut"; status: "begärd" | "beviljad" | "levererad" | "återlämnad"; begard: number; beviljad?: number; levererad?: number; syfte: string; msgId?: string; }
export interface Begaran { id: string; typ: "hemvarnet" | "molos"; status: "begärd" | "beviljad" | "på plats" | "avslutad"; begard: number; beviljad?: number; paPlats?: number; text: string; msgId?: string; }
export interface Atgard { min: number; strackId: string; resId: string; typ: string; prio: Prio; svarstid: number; tidTillKlar: number; km: number; agare: string; }
export interface Forslag { id: string; minut: number; text: string; steg: number; }
export interface VinterState {
  aktiv: boolean; minut: number; spelar: boolean; tempo: number; autoFordela: boolean; autoStab: boolean;
  vader: Vader; prognos: { min: number; text: string }[]; strackor: Strack[]; fordon: Fordon[]; omraden: ElOmrade[];
  lager: { diesel: number; salt: number; sand: number }; handelser: Handelse[]; lan: Lan[]; begaran: Begaran[]; atgarder: Atgard[]; forslag: Forslag[];
  nastaSteg: number; maxSnodjup: Record<string, number>; slut: boolean; seq: number;
  ledningsgator: Ledningsgata[]; molosRapporter: MolosRapport[];
}

export const OVNINGSSTART = new Date(2027, 0, 14, 4, 0, 0).getTime(); // tors 14 jan 2027 kl 04.00 (övningstid)
export const PRIO_REGLER: Record<Prio, { startCm: number; malMin: number; text: string }> = {
  1: { startCm: 3, malMin: 120, text: "Utryckningsvägar, sjukhus, vårdboenden, trygghetspunkter, kollektivtrafikstråk" },
  2: { startCm: 6, malMin: 240, text: "Övriga huvudgator och matargator" },
  3: { startCm: 10, malMin: 480, text: "Lokalgator, landsbygdsvägar och gång- och cykelvägar" },
};
const RUTFAKTOR: Record<Prio, number> = { 1: 3, 2: 4, 3: 6 };
export const EGEN = "Egna fordon, Mölndals stad";
export const MOLOS_NOD: Record<string, string> = { mol1: "MOLOS", mol2: "MOLOS2" };
/** Röjningstakt i km skadad ledningsgata per timme (antagande för övningen). */
export const ROJTAKT: Record<string, number> = { me1: 0.8, me2: 0.8, mol1: 1.4, mol2: 1.1 };
const UPPSTALLNING: [number, number] = [12.12, 57.655]; // MOLOS uppställningsplats (exempel)
export const SKIFT_MAX_MIN = 600; // förenklad passgräns (10 h) – inte en tolkning av kör- och vilotidsreglerna

function langd(pts: [number, number][]) { let s = 0; for (let i = 1; i < pts.length; i++) { const a = km(...pts[i - 1]), b = km(...pts[i]); s += Math.hypot(a[0] - b[0], a[1] - b[1]); } return s; }
function st(id: string, namn: string, prio: Prio, kategori: string, ansvar: StrackAnsvar, omrade: string, ungefar: [number, number][], gc = false): Strack {
  const pts = VAGGEOMETRI[id] ?? ungefar; // verklig väggeometri (OSRM/OSM) om den finns
  const l = langd(pts);
  // rutKm: körd längd för hela röjningsslingan (inkl. anslutande gator, båda riktningar) – schablon för övningen.
  return { id, namn, prio, kategori, ansvar, omrade, pts, gc, langdKm: Math.round(l * 10) / 10, rutKm: Math.round((l * RUTFAKTOR[prio] + 1) * 10) / 10, snodjup: 0.5, halka: 0.2 };
}
export function mitt(s: Strack): [number, number] { const p = s.pts[Math.floor(s.pts.length / 2)]; return km(p[0], p[1]); }

export function startVinter(): VinterState {
  const strackor: Strack[] = [
    st("S1", "Göteborgsvägen: stadshuset – Mölndals sjukhus", 1, "Utryckningsväg / sjukhus", "SS", "CEN", [[12.0143, 57.6575], [12.0109, 57.661], [12.0089, 57.6744]]),
    st("S2", "Frejagatan: TP Aktiviteten/Fässbergsskolan", 1, "Trygghetspunkt", "SS", "FAS", [[12.0143, 57.6575], [12.0038, 57.6556]]),
    st("S3", "Ekgårdsvägen: TP Streteredsskolan, Kållered", 1, "Trygghetspunkt", "ENT", "KAL", [[12.0555, 57.6062], [12.0759, 57.6074]]),
    st("S4", "Sagbrovägen: TP Almåshallen, Lindome", 1, "Trygghetspunkt", "ENT", "LIN", [[12.0787, 57.576], [12.084, 57.577]]),
    st("S5", "Infart vårdboende Lindome (exempel)", 1, "Vårdboende", "ENT", "LIN", [[12.084, 57.577], [12.1028, 57.582]]),
    st("S6", "Busstråk centrum – Kållered (exempel)", 1, "Kollektivtrafikstråk", "SS", "ABY", [[12.0188, 57.6493], [12.0356, 57.6312], [12.0555, 57.6062]]),
    st("S7", "Balltorp – Åby huvudgator", 2, "Huvudgata", "SS", "ABY", [[12.0188, 57.6493], [12.0205, 57.6298]]),
    st("S8", "Kikås – Gunnebo", 2, "Huvudgata", "SS", "KIK", [[12.0262, 57.656], [12.0467, 57.6508], [12.0572, 57.6574]]),
    st("S9", "Kållered – Lindome (gamla riksvägen, exempel)", 2, "Matargata", "ENT", "LIN", [[12.0555, 57.6062], [12.06, 57.585], [12.0787, 57.576]]),
    st("S10", "Fässberg – Toltorpsdalen", 2, "Huvudgata", "SS", "FAS", [[12.0038, 57.6556], [11.9789, 57.671]]),
    st("S11", "Landsväg mot Hällesåker (exempel)", 3, "Landsbygdsväg", "ENT", "HAL", [[12.084, 57.577], [12.15, 57.59], [12.1895, 57.5996]]),
    st("S12", "Lokalgator Rävekärr", 3, "Lokalgata", "SS", "KIK", [[12.0373, 57.6432], [12.0467, 57.6508]]),
    st("S13", "Lokalgator Kållered", 3, "Lokalgata", "ENT", "KAL", [[12.0555, 57.6062], [12.07, 57.615]]),
    st("S14", "Gång- och cykelvägar centrum", 3, "GC-väg", "SS", "CEN", [[12.0143, 57.6575], [12.0188, 57.6493]], true),
    st("S15", "Gång- och cykelvägar Lindome", 3, "GC-väg", "SS", "LIN", [[12.0787, 57.576], [12.084, 57.584]], true),
    st("T1", "E6 genom Mölndal (statlig väg, Trafikverket)", 1, "Statlig väg – samordning", "TRV", "ABY", [[12.008, 57.675], [12.02, 57.655], [12.0356, 57.6312], [12.055, 57.6], [12.068, 57.56]]),
    st("T2", "Väg 40 vid Mölnlycke (statlig väg, ungefärlig)", 1, "Statlig väg – samordning", "TRV", "KIK", [[12.05, 57.668], [12.11, 57.66], [12.16, 57.662]]),
  ];
  const omraden: ElOmrade[] = [
    { id: "CEN", namn: "Mölndal centrum", natstation: "N1", lon: 12.012, lat: 57.659, rKm: 1.3, kunder: 6200, sarbara: 85, fjv: true, avbrott: false, totalMin: 0, antalAvbrott: 0 },
    { id: "FAS", namn: "Fässberg/Toltorp", natstation: "N2", lon: 11.99, lat: 57.659, rKm: 1.2, kunder: 4100, sarbara: 40, fjv: true, avbrott: false, totalMin: 0, antalAvbrott: 0 },
    { id: "ABY", namn: "Åby/Balltorp/Solängen", natstation: "N3", lon: 12.012, lat: 57.638, rKm: 1.4, kunder: 3800, sarbara: 30, fjv: true, avbrott: false, totalMin: 0, antalAvbrott: 0 },
    { id: "KIK", namn: "Kikås/Gunnebo/Rävekärr", natstation: "N4", lon: 12.046, lat: 57.651, rKm: 1.3, kunder: 3300, sarbara: 35, fjv: true, avbrott: false, totalMin: 0, antalAvbrott: 0 },
    { id: "KAL", namn: "Kållered", natstation: "N5", lon: 12.062, lat: 57.609, rKm: 1.7, kunder: 4500, sarbara: 45, fjv: true, avbrott: false, totalMin: 0, antalAvbrott: 0 },
    { id: "LIN", namn: "Lindome", natstation: "N6", lon: 12.08, lat: 57.579, rKm: 1.9, kunder: 5200, sarbara: 60, fjv: false, avbrott: false, totalMin: 0, antalAvbrott: 0 },
    { id: "HAL", namn: "Hällesåker (landsbygd)", natstation: "N7", lon: 12.18, lat: 57.598, rKm: 2.4, kunder: 900, sarbara: 25, fjv: false, avbrott: false, totalMin: 0, antalAvbrott: 0 },
  ];
  const depa = km(12.0188, 57.6493), ent = km(12.05, 57.615);
  // Egna fordon (Mölndals stad, Stadsservice, bas Skedebrogatan 1) startar på depån; entreprenörens fordon vid entreprenörens bas.
  const fordon: Fordon[] = ["v1", "v2", "v3", "v4", "v5", "v6", "v7", "v8", "v9"].map((id) => ({ resId: id, status: "ledig" as FStatus, pos: depa, skiftStart: id === "v3" ? -240 : 0, bransle: id === "v2" ? 55 : 88 }));
  for (const id of ["ea1", "ea2"]) fordon.push({ resId: id, status: "ledig", pos: ent, skiftStart: 0, bransle: 85 });
  const lg = (id: string, namn: string, omrade: string, skada: number, pts: [number, number][]): Ledningsgata => ({ id, namn, omrade, pts, langdKm: Math.round(langd(pts) * 10) / 10, skada, kvarKm: 0, status: "hel", rojtAv: {} });
  const ledningsgator: Ledningsgata[] = [
    lg("L1", "Ledningsgata Lindome – Tulebo (exempel)", "LIN", 0.5, [[12.085, 57.585], [12.095, 57.604], [12.11, 57.612]]),
    lg("L2", "Ledningsgata Lindome östra (exempel)", "LIN", 0.4, [[12.09, 57.575], [12.13, 57.58]]),
    lg("L3", "Ledningsgata Hällesåker västra (exempel)", "HAL", 0.6, [[12.13, 57.585], [12.17, 57.596]]),
    lg("L4", "Ledningsgata Hällesåker östra (exempel)", "HAL", 0.6, [[12.17, 57.596], [12.22, 57.605], [12.25, 57.61]]),
  ];
  return {
    aktiv: true, minut: 0, spelar: false, tempo: 3, autoFordela: true, autoStab: true,
    vader: { temp: -2, snoCmH: 0.3, vind: 5, nederbord: "snö", vagyta: "Tunt snölager", halkrisk: "medel" }, prognos: [],
    strackor, fordon, omraden, lager: { diesel: 18, salt: 22, sand: 40 }, handelser: [], lan: [], begaran: [], atgarder: [], forslag: [],
    nastaSteg: 0, maxSnodjup: {}, slut: false, seq: 0, ledningsgator, molosRapporter: [],
  };
}

// ---------- Övningsmanus ----------
export interface Steg { minut: number; rubrik: string; beslut?: boolean; gor: (e: VinterMotor) => void; }

export interface VinterCtx {
  logg(kat: LoggKat, text: string, aktor?: string): void;
  resurser(): Resurs[]; tp(): Trygghetspunkt[]; nod(id: string): NetNode | undefined;
  skapaVinterAO(o: { rubrik: string; beskrivning: string; prio: Prio; enhetId: string; plats: string }): string | undefined;
  aoStatus(aoId: string, st: "påbörjad" | "klar", av: string, via?: string): void;
  skickaText(fran: string, till: string, text: string, ref: string, prio?: Prio): string;
  msgStatus(id: string): MsgStatus | undefined;
  syncStrom(avbrott: string[]): void;
}

export class VinterMotor {
  constructor(public v: () => VinterState, public ctx: VinterCtx) {}
  get s() { return this.v(); }
  tidText(min = this.s.minut) { const d = new Date(OVNINGSSTART + min * 60000); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); }
  logg(kat: LoggKat, text: string, aktor = "Vinterövning") { this.ctx.logg(kat, "[" + this.tidText() + "] " + text, aktor); }
  res(id: string) { return this.ctx.resurser().find((r) => r.id === id); }
  strack(id: string) { return this.s.strackor.find((x) => x.id === id)!; }
  omr(id: string) { return this.s.omraden.find((o) => o.id === id)!; }
  fordon(id: string) { return this.s.fordon.find((f) => f.resId === id); }
  nyId(p: string) { return p + (++this.s.seq); }

  /** Kör övningen framåt dt minuter (i steg om högst 1 minut). */
  kor(dt: number) {
    const s = this.s; if (s.slut) return;
    let kvar = dt;
    while (kvar > 0) {
      const d = Math.min(1, kvar); kvar -= d;
      s.minut += d;
      while (s.nastaSteg < MANUS.length && MANUS[s.nastaSteg].minut <= s.minut) {
        const steg = MANUS[s.nastaSteg++];
        if (steg.beslut && !s.autoStab) { s.forslag.push({ id: this.nyId("F"), minut: s.minut, text: steg.rubrik, steg: s.nastaSteg - 1 }); this.logg("SYSTEM", "Förslag till beslut: " + steg.rubrik + " (väntar på stab)"); }
        else steg.gor(this);
      }
      this.vaderSteg(d); this.fordonSteg(); this.rojSteg(d); this.elSteg(); this.lanSteg(); this.begaranSteg();
      if (s.autoFordela) this.fordela();
    }
  }

  utforForslag(id: string) { const s = this.s; const f = s.forslag.find((x) => x.id === id); if (!f) return; s.forslag = s.forslag.filter((x) => x !== f); MANUS[f.steg].gor(this); }

  private vaderSteg(d: number) {
    const s = this.s, w = s.vader;
    const fakt: Record<string, number> = { HAL: 1.35, LIN: 1.15, KAL: 1.1 };
    for (const x of s.strackor) {
      if (w.nederbord === "snö") x.snodjup += (w.snoCmH * d / 60) * (fakt[x.omrade] ?? 1);
      if (w.nederbord === "underkylt regn") x.halka = Math.min(1, x.halka + 0.03 * d);
      else if (w.temp < 0 && w.nederbord === "uppehåll") x.halka = Math.min(1, x.halka + 0.0025 * d);
      else if (w.nederbord === "snö") x.halka = Math.min(1, x.halka + 0.001 * d);
      s.maxSnodjup[x.id] = Math.max(s.maxSnodjup[x.id] ?? 0, x.snodjup);
      if (x.ansvar === "TRV") continue;
      const behov = x.snodjup >= PRIO_REGLER[x.prio].startCm && !x.gc ? "plog" : x.halka >= 0.6 || (x.gc && x.snodjup >= 4) ? "halka" : undefined;
      if (behov && x.behovSedan == null) { x.behovSedan = s.minut; x.behovTyp = behov; }
    }
    const hr = Math.max(...s.strackor.map((x) => x.halka));
    w.halkrisk = hr > 0.85 ? "mycket hög" : hr > 0.6 ? "hög" : hr > 0.35 ? "medel" : "låg";
  }

  private kravFor(x: Strack): Formaga[] { if (x.gc) return ["saltspridare", "sandspridare"]; return x.behovTyp === "halka" ? ["saltspridare", "sandspridare"] : ["plog"]; }

  /** Automatisk fördelning: högst prioritet och längst väntan först, närmaste lediga fordon med rätt förmåga. */
  fordela() {
    const s = this.s;
    const behov = s.strackor.filter((x) => x.behovSedan != null && !x.tilldelad && x.ansvar !== "TRV").sort((a, b) => a.prio - b.prio || a.behovSedan! - b.behovSedan!);
    for (const x of behov) {
      const krav = this.kravFor(x);
      const kandidater = s.fordon.filter((f) => {
        const r = this.res(f.resId); if (!r || f.status !== "ledig" || f.bransle < 15) return false;
        if (s.minut - f.skiftStart >= SKIFT_MAX_MIN) return false;
        if (!r.formagor?.some((k) => krav.includes(k))) return false;
        if (x.gc !== (!r.formagor.includes("plog") && !r.formagor.includes("lastning"))) { if (x.gc) return false; }
        const egen = x.ansvar === "SS" ? (r.agare === EGEN || r.lanStatus === "inlånad") : r.agare?.startsWith("Entreprenör");
        const vantat = s.minut - x.behovSedan! > 30; // fördela om över ansvarsgräns efter 30 min väntan
        return egen || vantat;
      });
      if (!kandidater.length) continue;
      const m = mitt(x);
      kandidater.sort((a, b) => Math.hypot(a.pos[0] - m[0], a.pos[1] - m[1]) - Math.hypot(b.pos[0] - m[0], b.pos[1] - m[1]));
      this.tilldela(kandidater[0].resId, x.id);
    }
  }

  tilldela(resId: string, strackId: string) {
    const s = this.s; const f = this.fordon(resId); const x = this.strack(strackId); const r = this.res(resId);
    if (!f || !x || !r || f.status !== "ledig") return false;
    const typ: Uppdrag["typ"] = x.behovTyp === "halka" || x.gc ? (r.formagor?.includes("saltspridare") ? "salt" : "sand") : "plog";
    const m = mitt(x);
    const resa = Math.hypot(f.pos[0] - m[0], f.pos[1] - m[1]) / 30 * 60 + 5;
    const arbete = x.rutKm / (typ === "plog" ? 18 : 25) * 60 * (x.snodjup > 10 ? 1.4 : 1) + 5;
    const korsAnsvar = !(x.ansvar === "SS" ? r.agare === EGEN || r.lanStatus === "inlånad" : r.agare?.startsWith("Entreprenör"));
    const u: Uppdrag = { id: this.nyId("U"), typ, strackId, fran: f.pos, mal: m, malText: x.namn, skapad: s.minut, startArbete: s.minut + resa, klar: s.minut + resa + arbete, behovSedan: x.behovSedan, prio: x.prio };
    u.aoId = this.ctx.skapaVinterAO({ rubrik: (typ === "plog" ? "Ploga" : typ === "salt" ? "Salta" : "Sanda") + " P" + x.prio + ": " + x.namn, beskrivning: (korsAnsvar ? "Omfördelat över ansvarsgräns. " : "") + "Snödjup " + x.snodjup.toFixed(1) + " cm, halkrisk " + Math.round(x.halka * 100) + " %. Slinga " + x.rutKm + " km.", prio: x.prio, enhetId: resId, plats: x.namn });
    f.uppdrag = u; f.status = "på väg"; x.tilldelad = resId;
    this.logg("ARBETSORDER", (r.anrop ?? r.namn) + " tilldelas " + u.typ + " P" + x.prio + " " + x.namn + (korsAnsvar ? " (omfördelad)" : ""), "Driftledning vinter");
    return true;
  }

  /** Allmänt uppdrag till en enhet (lyft, terräng, felavhjälpning) med fast tid. */
  specialUppdrag(resId: string, typ: Uppdrag["typ"], malText: string, lon: number, lat: number, arbetsMin: number, prio: Prio = 1) {
    const s = this.s; let f = this.fordon(resId); const r = this.res(resId); if (!r) return;
    const mal = km(lon, lat);
    if (!f) { f = { resId, status: "ledig", pos: r.nodId ? (() => { const n = this.ctx.nod(r.nodId!); return n ? [n.x, n.y] as [number, number] : mal; })() : mal, skiftStart: s.minut, bransle: 80 }; s.fordon.push(f); }
    if (f.status !== "ledig") { this.logg("RESURS", (r.anrop ?? r.namn) + " är upptagen och kan inte ta uppdraget " + malText + " nu."); return; }
    const resa = Math.hypot(f.pos[0] - mal[0], f.pos[1] - mal[1]) / (typ === "terräng" ? 15 : 30) * 60 + 5;
    const u: Uppdrag = { id: this.nyId("U"), typ, fran: f.pos, mal, malText, skapad: s.minut, startArbete: s.minut + resa, klar: s.minut + resa + arbetsMin, prio };
    u.aoId = this.ctx.skapaVinterAO({ rubrik: malText, beskrivning: "Uppdrag i vinterövningen.", prio, enhetId: resId, plats: malText });
    f.uppdrag = u; f.status = "på väg";
    this.logg("ARBETSORDER", (r.anrop ?? r.namn) + ": " + malText);
  }

  private fordonSteg() {
    const s = this.s;
    for (const f of s.fordon) {
      const r = this.res(f.resId);
      if (f.status === "vila" && f.vilaTill != null && s.minut >= f.vilaTill) { f.status = "ledig"; f.skiftStart = s.minut; f.vilaTill = undefined; this.logg("RESURS", (r?.anrop ?? f.resId) + ": förarbyte klart, ny förare i tjänst."); }
      if (f.status === "tankar" && f.vilaTill != null && s.minut >= f.vilaTill) { f.status = "ledig"; f.bransle = 95; f.vilaTill = undefined; s.lager.diesel = Math.max(0, s.lager.diesel - 0.25); }
      const u = f.uppdrag; if (!u) { if (f.status === "ledig" && f.bransle < 20 && r?.agare === EGEN) { f.status = "tankar"; f.vilaTill = s.minut + 25; f.pos = km(12.0188, 57.6493); this.logg("RESURS", (r?.anrop ?? f.resId) + " åker till depån och tankar."); } continue; }
      if (f.status === "på väg" || f.status === "arbetar") { f.bransle = Math.max(0, f.bransle - 0.09); s.lager.diesel = Math.max(0, s.lager.diesel - 0.0004); }
      if (f.status === "på väg") {
        const p = Math.min(1, (s.minut - u.skapad) / Math.max(1, u.startArbete - u.skapad));
        f.pos = [u.fran[0] + (u.mal[0] - u.fran[0]) * p, u.fran[1] + (u.mal[1] - u.fran[1]) * p];
        this.flyttaNod(f);
        if (s.minut >= u.startArbete) { f.status = "arbetar"; f.pos = u.mal; this.flyttaNod(f); if (u.aoId) this.ctx.aoStatus(u.aoId, "påbörjad", r?.anrop ?? f.resId, "fordonsrapport (simulerad)"); if (u.typ === "röjning") { f.senastRapport = s.minut; this.rapport(f, "på plats vid " + u.malText + ", röjning påbörjad"); } }
      } else if (f.status === "arbetar" && u.typ !== "röjning" && s.minut >= u.klar) {
        f.pos = u.mal; f.status = "ledig"; f.uppdrag = undefined;
        if (u.aoId) this.ctx.aoStatus(u.aoId, "klar", r?.anrop ?? f.resId, "fordonsrapport (simulerad)");
        if (u.strackId) {
          const x = this.strack(u.strackId);
          if (u.typ === "plog") { x.snodjup = 0.5; x.senastPlog = s.minut; if (r?.formagor?.includes("saltspridare") && s.vader.temp > -12 && s.lager.salt > 0.3) { x.halka = 0.15; x.senastSalt = s.minut; s.lager.salt = Math.max(0, s.lager.salt - x.rutKm * 0.12); } else x.halka = Math.max(0.2, x.halka - 0.2); }
          else if (u.typ === "salt") { if (s.lager.salt > 0.2) { x.halka = 0.1; x.senastSalt = s.minut; s.lager.salt = Math.max(0, s.lager.salt - x.rutKm * 0.12); } else { x.halka = 0.35; s.lager.sand = Math.max(0, s.lager.sand - x.rutKm * 0.3); this.logg("RESURS", "Saltet är slut – sand används i stället på " + x.namn); } if (x.gc) x.snodjup = Math.min(x.snodjup, 1); }
          else if (u.typ === "sand") { x.halka = 0.3; s.lager.sand = Math.max(0, s.lager.sand - x.rutKm * 0.3); if (x.gc) x.snodjup = Math.min(x.snodjup, 1.5); }
          const vantat = u.behovSedan != null ? u.startArbete - u.behovSedan : 0;
          s.atgarder.push({ min: s.minut, strackId: x.id, resId: f.resId, typ: u.typ, prio: x.prio, svarstid: Math.round(vantat), tidTillKlar: Math.round(u.behovSedan != null ? s.minut - u.behovSedan : 0), km: x.rutKm, agare: r?.agare ?? r?.organisation ?? "" });
          x.behovSedan = undefined; x.behovTyp = undefined; x.tilldelad = undefined;
        }
        this.logg("ARBETSORDER", (r?.anrop ?? f.resId) + " klar: " + u.malText + ".");
      }
      if (!f.uppdrag && f.status === "ledig" && s.minut - f.skiftStart >= SKIFT_MAX_MIN && r?.kategori === "fordon" && !r.organisation) {
        const pool = this.res("p3");
        f.pos = km(12.0188, 57.6493);
        if (pool && pool.antal > 0) { pool.antal--; f.status = "vila"; f.vilaTill = s.minut + 30; this.logg("RESURS", (r?.anrop ?? f.resId) + ": föraren har nått passgränsen (10 h, förenklad regel). Förarbyte från reservpoolen på depån, 30 min."); }
        else { f.status = "vila"; f.vilaTill = s.minut + 660; this.logg("RESURS", (r?.anrop ?? f.resId) + ": föraren har nått passgränsen och ingen avlösare finns. Fordonet står."); }
      }
    }
  }

  private elSteg() {
    const s = this.s;
    for (const o of s.omraden) {
      if (o.avbrott) {
        o.totalMin++;
        const gator = s.ledningsgator.filter((g) => g.omrade === o.id && g.status !== "hel");
        const kvar = gator.reduce((a, g) => a + g.kvarKm, 0);
        if (kvar <= 0.0001 && o.aterkoppling == null) { o.aterkoppling = s.minut + 30; this.logg("RESURS", "Mölndal Energi: ledningsgatorna i " + o.namn + " är röjda. Felavhjälpning och återinkoppling av nätstation " + o.natstation + " pågår (30 min).", "Mölndal Energi"); }
        if (o.aterkoppling == null) { const takt = this.rojTaktOmrade(o.id); o.prognos = takt > 0 ? Math.round(s.minut + (kvar / takt) * 60 + 30) : undefined; } else o.prognos = o.aterkoppling;
        if (o.aterkoppling != null && s.minut >= o.aterkoppling) {
          o.avbrott = false; o.aterkoppling = undefined; const tid = s.minut - (o.avbrottStart ?? s.minut);
          this.logg("RESURS", "Mölndal Energi: strömmen åter i " + o.namn + " (nätstation " + o.natstation + ") efter " + Math.floor(tid / 60) + " h " + (tid % 60) + " min.", "Mölndal Energi");
          this.ctx.syncStrom(s.omraden.filter((x) => x.avbrott).map((x) => x.id));
          for (const t of this.ctx.tp()) if (t.omrade === o.id && t.typ === "värmestuga" && t.oppen === "öppen" && !s.omraden.some((x) => x.avbrott && x.id === o.id)) { t.behov = t.behov.filter((b) => !b.startsWith("Strömlöst")); }
        }
        if (o.avbrottStart != null && s.minut - o.avbrottStart === 120 && s.vader.temp < -3) this.logg("TP", "LARM: " + o.namn + " har varit strömlöst i 2 h i kyla (" + s.vader.temp + " °C). Cirka " + o.sarbara + " hushåll med hemtjänst eller trygghetslarm behöver kontrolleras (aggregerat antal, inga personuppgifter).");
      }
    }
  }

  startaAvbrott(ids: string[], orsak: string, lag: Record<string, string>) {
    const s = this.s;
    for (const g of s.ledningsgator) if (ids.includes(g.omrade)) { g.kvarKm = Math.round(g.langdKm * g.skada * 10) / 10; g.status = "skadad"; }
    for (const id of ids) {
      const o = this.omr(id); o.avbrott = true; o.avbrottStart = s.minut; o.prognos = undefined; o.aterkoppling = undefined; o.lag = lag[id]; o.antalAvbrott++;
      for (const t of this.ctx.tp()) if (t.omrade === id && !t.reservkraft) { if (!t.behov.includes("Strömlöst – saknar reservkraft")) t.behov.push("Strömlöst – saknar reservkraft"); }
    }
    this.ctx.syncStrom(s.omraden.filter((x) => x.avbrott).map((x) => x.id));
    this.logg("RESURS", "Mölndal Energi: strömavbrott i " + ids.map((i) => this.omr(i).namn).join(" och ") + ". Orsak: " + orsak + ". Ca " + ids.reduce((a, i) => a + this.omr(i).kunder, 0) + " kunder. Fjärrvärmen påverkas där pumpar saknar reservkraft.", "Mölndal Energi");
  }

  begar(typ: Begaran["typ"], text: string) {
    const s = this.s;
    if (s.begaran.some((b) => b.typ === typ && b.status !== "avslutad")) return;
    const b: Begaran = { id: this.nyId("B"), typ, status: "begärd", begard: s.minut, text };
    if (typ === "hemvarnet") {
      b.msgId = this.ctx.skickaText("KH", "BV206", "BEGÄRAN OM STÖD (förordning 2002:375): " + text, "BEG-HV", 1);
      for (const id of ["hv", "bv"]) { const r = this.res(id); if (r) r.begaranStatus = "begärd"; }
      this.logg("RESURS", "Stab: begäran om stöd från Hemvärnet skickad – " + text + ". Hemvärnet leder sina egna resurser.", "Stab");
    } else {
      b.msgId = this.ctx.skickaText("ME", "KH", "MÖLNDAL ENERGI AVROPAR MOLOS VIA SVENSKA KRAFTNÄT: " + text, "AVR-MOLOS", 1);
      for (const id of ["mol", "mol1", "mol2"]) { const r = this.res(id); if (r) r.begaranStatus = "begärd"; }
      this.logg("RESURS", "Mölndal Energi avropar två MOLOS-grupper via Svenska kraftnät (kommunen informeras och samordnar): " + text, "Mölndal Energi");
    }
    s.begaran.push(b);
  }

  private begaranSteg() {
    const s = this.s;
    for (const b of s.begaran) {
      if (b.status === "begärd" && s.minut - b.begard >= (b.typ === "hemvarnet" ? 60 : 50)) {
        b.status = "beviljad"; b.beviljad = s.minut;
        const ids = b.typ === "hemvarnet" ? ["hv", "bv"] : ["mol", "mol1", "mol2"]; for (const id of ids) { const r = this.res(id); if (r) r.begaranStatus = "beviljad"; }
        this.logg("RESURS", b.typ === "hemvarnet" ? "Försvarsmakten beviljar stöd: Hemvärnet ställer en Bandvagn 206 med besättning till förfogande (simulerat beslut)." : "Svenska kraftnät kontaktar MOLOS-besättning (FRO). Gruppen är på väg (simulerat).", b.typ === "hemvarnet" ? "Hemvärnet" : "Svenska kraftnät");
      }
      if (b.status === "beviljad" && s.minut - (b.beviljad ?? 0) >= (b.typ === "hemvarnet" ? 30 : 70)) {
        b.status = "på plats"; b.paPlats = s.minut;
        if (b.typ === "hemvarnet") {
          for (const id of ["hv", "bv"]) { const r = this.res(id); if (r) { r.begaranStatus = "på plats"; r.status = "insatt"; } }
          this.logg("RESURS", "Hemvärnets Bv 206 på plats. Stöduppdrag enligt beviljad begäran.", "Hemvärnet");
          this.specialUppdrag("bv", "terräng", "Stöduppdrag Bv 206: hemtjänstbesök och sjuktransport i Hällesåker", 12.18, 57.598, 150);
        } else {
          for (const id of ["mol", "mol1", "mol2"]) { const r = this.res(id); if (r) { r.begaranStatus = "på plats"; r.status = "insatt"; } }
          const start = km(...UPPSTALLNING);
          for (const id of ["mol1", "mol2"]) {
            let f = this.fordon(id); if (!f) { f = { resId: id, status: "ledig", pos: start, skiftStart: s.minut, bransle: 95 }; s.fordon.push(f); } else { f.status = "ledig"; f.pos = start; }
            const n = this.ctx.nod(MOLOS_NOD[id]); if (n) { n.igang = true; n.x = start[0]; n.y = start[1]; }
          }
          this.logg("NÄT", "Två MOLOS-grupper (bandvagnar och terrängfordon, bemannade av FRO-utbildade operatörer) har anlänt till uppställningsplatsen. Noderna MOLOS och MOLOS2 är igång i FRO-sambandsnätet som repeatrar. Övningsexempel – ingen verifierad teknisk integration.", "MOLOS");
          this.molosFordela();
        }
      }
    }
  }

  begarLan(resId: string, syfte: string) {
    const s = this.s; const r = this.res(resId); if (!r || !r.nodId) return;
    if (s.lan.some((l) => l.resId === resId && l.status !== "återlämnad")) return;
    const l: Lan = { id: this.nyId("L"), resId, fran: r.organisation ?? "", till: "Mölndals stad", riktning: "in", status: "begärd", begard: s.minut, syfte };
    l.msgId = this.ctx.skickaText("KH", r.nodId, "BEGÄRAN OM RESURS (ömsesidig hjälp): " + r.namn + ". Syfte: " + syfte, "LÅN-" + resId.toUpperCase(), 2);
    s.lan.push(l);
    this.logg("RESURS", "Mölndal begär lån av " + r.namn + " från " + r.organisation + ". Syfte: " + syfte + ".", "Stab");
  }

  lanaUt(resId: string, till: string, syfte: string) {
    const s = this.s; const r = this.res(resId); if (!r) return;
    const f = this.fordon(resId);
    if (f && f.status !== "ledig") { this.logg("RESURS", (r.anrop ?? r.namn) + " är upptagen – utlåning till " + till + " får vänta."); return; }
    const nod = till.startsWith("Härryda") ? "HAR" : till.startsWith("Göteborg") ? "GBG" : "KBA";
    const l: Lan = { id: this.nyId("L"), resId, fran: "Mölndals stad", till, riktning: "ut", status: "beviljad", begard: s.minut, beviljad: s.minut, syfte };
    l.msgId = this.ctx.skickaText("KH", nod, "BESKED: Mölndal lånar ut " + (r.anrop ?? r.namn) + " till " + till + ". Syfte: " + syfte, "UTLÅN-" + resId.toUpperCase(), 2);
    s.lan.push(l); r.lanStatus = "utlånad"; r.lanTill = till; r.status = "insatt";
    if (f) f.status = "utlånad";
    this.logg("RESURS", "Mölndal lånar ut " + (r.anrop ?? r.namn) + " till " + till + " (" + syfte + ").", "Stab");
  }

  aterlamna(lanId: string) {
    const s = this.s; const l = s.lan.find((x) => x.id === lanId); if (!l || l.status === "återlämnad") return;
    const r = this.res(l.resId); l.status = "återlämnad";
    if (r) { r.lanStatus = "egen"; r.lanTill = undefined; r.status = l.riktning === "in" ? "reserv" : "tillgänglig"; }
    const f = this.fordon(l.resId);
    if (f) { if (l.riktning === "ut") f.status = "ledig"; else { s.fordon = s.fordon.filter((x) => x !== f); } }
    this.logg("RESURS", (r?.namn ?? l.resId) + " återlämnad (" + (l.riktning === "in" ? "till " + l.fran : "från " + l.till) + ").", "Stab");
  }

  private lanSteg() {
    const s = this.s;
    for (const l of s.lan) {
      if (l.riktning !== "in") continue;
      if (l.status === "begärd") {
        const ms = l.msgId ? this.ctx.msgStatus(l.msgId) : "kvitterad";
        const telefon = s.minut - l.begard >= 60 && !(ms === "levererad" || ms === "kvitterad");
        if (((ms === "levererad" || ms === "kvitterad" || ms === "misslyckad") && s.minut - l.begard >= 20) || telefon) {
          l.status = "beviljad"; l.beviljad = s.minut;
          this.logg("RESURS", l.fran + " beviljar lån av " + (this.res(l.resId)?.namn ?? l.resId) + (ms === "misslyckad" || telefon ? " (besked via telefon – radiomeddelandet hade inte kommit fram)" : "") + ".", l.fran);
        }
      } else if (l.status === "beviljad" && s.minut - (l.beviljad ?? 0) >= 35) {
        l.status = "levererad"; l.levererad = s.minut;
        const r = this.res(l.resId);
        if (r) {
          r.lanStatus = "inlånad"; r.status = "tillgänglig";
          if (r.kategori === "materiel" && /salt/i.test(r.namn)) { s.lager.salt += r.antal; this.logg("RESURS", "Saltlagret fylls på med " + r.antal + " t från " + l.fran + "."); }
          if (r.formagor?.includes("plog")) s.fordon.push({ resId: r.id, status: "ledig", pos: km(12.0188, 57.6493), skiftStart: s.minut, bransle: 90 });
          if (r.kategori === "reservkraft") { const vs = this.ctx.tp().find((t) => t.id === "vs1"); if (vs) { vs.reservkraft = true; vs.brandstimmar = r.brandstimmar ?? 24; vs.behov = vs.behov.filter((b) => !b.startsWith("Strömlöst")); this.logg("TP", "Reservkraftverket från Härryda är inkopplat på värmestugan i Hällesåker."); } }
        }
        this.logg("RESURS", (r?.namn ?? l.resId) + " levererad till Mölndal.", l.fran);
      }
    }
  }

  oppnaTP(id: string, oppen: Trygghetspunkt["oppen"], besokare?: number) {
    const t = this.ctx.tp().find((x) => x.id === id); if (!t) return;
    t.oppen = oppen; if (besokare != null) t.besokare = besokare;
    if (oppen === "öppen" && !t.reservkraft && this.s.omraden.find((o) => o.id === t.omrade)?.avbrott && !t.behov.some((b) => b.startsWith("Strömlöst"))) t.behov.push("Strömlöst – saknar reservkraft");
    this.logg("TP", (t.typ === "värmestuga" ? "" : "Trygghetspunkt ") + t.namn + " → " + oppen + ".", "Stab");
  }

  handelse(h: Omit<Handelse, "id" | "minut" | "status">) {
    const s = this.s; const x: Handelse = { ...h, id: this.nyId("H"), minut: s.minut, status: "aktiv" }; s.handelser.unshift(x);
    this.logg("SYSTEM", (h.gemensam ? "GEMENSAM HÄNDELSE (" + h.kommuner.join(", ") + "): " : "Händelse: ") + h.rubrik + ". " + h.text);
    return x;
  }
  avslutaHandelse(rubrikStart: string) { const s = this.s; const h = s.handelser.find((x) => x.rubrik.startsWith(rubrikStart) && x.status === "aktiv"); if (h) { h.status = "avslutad"; h.slutMin = s.minut; this.logg("SYSTEM", "Händelsen avslutad: " + h.rubrik + "."); } }
  // ---------- Ledningsgator och MOLOS ----------
  flyttaNod(f: Fordon) { const id = MOLOS_NOD[f.resId]; if (!id) return; const n = this.ctx.nod(id); if (n && n.igang) { n.x = f.pos[0]; n.y = f.pos[1]; } }
  takt(resId: string) { const w = this.s.vader; const molos = resId.startsWith("mol"); let k = 1; if (w.snoCmH >= 2) k *= molos ? 0.8 : 0.6; if (w.nederbord === "underkylt regn") k *= 0.7; return (ROJTAKT[resId] ?? 0.5) * k; }
  rojTaktOmrade(omr: string) { let t = 0; for (const f of this.s.fordon) { const g = f.uppdrag?.gataId ? this.s.ledningsgator.find((x) => x.id === f.uppdrag!.gataId) : undefined; if (g && g.omrade === omr && (f.status === "arbetar" || f.status === "på väg")) t += this.takt(f.resId); } return t; }
  gata(id: string) { return this.s.ledningsgator.find((g) => g.id === id); }

  /** Arbetsorder för röjning av ledningsgata (Mölndal Energi beställer; MOLOS och egna felavhjälpningslag utför). */
  rojUppdrag(resId: string, gataId: string) {
    const s = this.s; const r = this.res(resId); const g = this.gata(gataId); if (!r || !g || g.status === "röjd" || g.status === "hel") return false;
    let f = this.fordon(resId);
    if (!f) { const n = r.nodId ? this.ctx.nod(r.nodId) : undefined; f = { resId, status: "ledig", pos: n ? [n.x, n.y] : km(11.9957, 57.639), skiftStart: s.minut, bransle: 90 }; s.fordon.push(f); }
    if (f.status === "utlånad" || f.status === "ej tillgänglig") return false;
    if (f.uppdrag?.gataId === gataId) return false;
    if (f.uppdrag) { this.logg("ARBETSORDER", (r.anrop ?? r.namn) + " omdirigeras från " + f.uppdrag.malText + "."); f.uppdrag = undefined; }
    const mid = g.pts[Math.floor((g.pts.length - 1) / 2)], mal = km(mid[0], mid[1]);
    const molos = resId.startsWith("mol");
    const resa = Math.hypot(f.pos[0] - mal[0], f.pos[1] - mal[1]) / (molos ? 15 : 30) * 60 + 5;
    const u: Uppdrag = { id: this.nyId("U"), typ: "röjning", gataId, fran: f.pos, mal, malText: g.namn, skapad: s.minut, startArbete: s.minut + resa, klar: 1e9, prio: 1 };
    u.aoId = this.ctx.skapaVinterAO({ rubrik: "Röj " + g.id + ": " + g.namn, beskrivning: "Beställt av Mölndal Energi. Skadad sträcka " + g.kvarKm.toFixed(1) + " km. Rapportera läget var 30:e minut till ledningen." + (molos ? " MOLOS – övningsexempel, ingen verifierad teknisk integration." : ""), prio: 1, enhetId: resId, plats: g.namn });
    f.uppdrag = u; f.status = "på väg";
    this.logg("ARBETSORDER", (r.anrop ?? r.namn) + " tilldelas röjning av " + g.namn + " (" + g.kvarKm.toFixed(1) + " km skadat).", molos ? "Mölndal Energi / MOLOS" : "Mölndal Energi");
    return true;
  }

  /** Mölndal Energis driftcentral fördelar lediga MOLOS-grupper till den ledningsgata som har mest kvar per tilldelad resurs. */
  molosFordela() {
    const s = this.s;
    for (const id of ["mol1", "mol2"]) {
      const f = this.fordon(id); if (!f || f.status !== "ledig" || f.uppdrag) continue;
      const kand = s.ledningsgator.filter((g) => g.status === "skadad" || g.status === "röjs");
      if (!kand.length) continue;
      const belast = (g: Ledningsgata) => g.kvarKm / (1 + s.fordon.filter((x) => x.uppdrag?.gataId === g.id).length);
      kand.sort((a, b) => belast(b) - belast(a));
      this.rojUppdrag(id, kand[0].id);
    }
  }

  rapport(f: Fordon, text: string) {
    const r = this.res(f.resId); const nod = MOLOS_NOD[f.resId]; if (!r || !nod) return;
    const full = "LÄGESRAPPORT " + (r.anrop ?? r.id) + " " + this.tidText() + ": " + text + ".";
    const msgId = this.ctx.skickaText(nod, "KH", full, "RAP-" + (r.anrop ?? r.id).replace(/\s/g, ""), 2);
    this.s.molosRapporter.unshift({ min: this.s.minut, resId: f.resId, till: "KH", text: full, msgId });
    if (this.s.molosRapporter.length > 60) this.s.molosRapporter.length = 60;
  }

  private rojSteg(d: number) {
    const s = this.s;
    for (const f of s.fordon) {
      const u = f.uppdrag; if (!u || u.typ !== "röjning" || f.status !== "arbetar" || !u.gataId) continue;
      const g = this.gata(u.gataId); if (!g) continue;
      if (g.status === "skadad") g.status = "röjs";
      const del = Math.min(g.kvarKm, (this.takt(f.resId) * d) / 60);
      g.kvarKm = Math.max(0, g.kvarKm - del); g.rojtAv[f.resId] = (g.rojtAv[f.resId] ?? 0) + del;
      if (MOLOS_NOD[f.resId] && s.minut - (f.senastRapport ?? 0) >= 30 && g.kvarKm > 0) { f.senastRapport = s.minut; this.rapport(f, "röjer " + g.namn + ", " + g.kvarKm.toFixed(1) + " km skadat kvar, takt " + this.takt(f.resId).toFixed(1) + " km/h"); }
      if (g.kvarKm <= 0.0001 && g.status !== "röjd") {
        g.status = "röjd"; g.kvarKm = 0;
        this.logg("RESURS", g.namn + " är röjd.", "Mölndal Energi");
        for (const x of s.fordon) if (x.uppdrag?.gataId === g.id) {
          const rx = this.res(x.resId); const ux = x.uppdrag;
          if (ux.aoId) this.ctx.aoStatus(ux.aoId, "klar", rx?.anrop ?? x.resId, MOLOS_NOD[x.resId] ? "MOLOS-rapport över FRO-nätet" : "fordonsrapport (simulerad)");
          if (MOLOS_NOD[x.resId]) { this.rapport(x, g.namn + " röjd, gruppen är ledig för nytt uppdrag"); const nod = MOLOS_NOD[x.resId]; this.ctx.skickaText(nod, "ME", "MOLOS " + (rx?.anrop ?? "") + ": " + g.namn + " röjd – klar för felavhjälpning.", "RAP-ME", 1); }
          x.uppdrag = undefined; x.status = "ledig";
          // Egna felavhjälpningslag fortsätter i samma område
          if (!MOLOS_NOD[x.resId]) { const nasta = s.ledningsgator.find((y) => y.omrade === g.omrade && (y.status === "skadad" || y.status === "röjs")); if (nasta) this.rojUppdrag(x.resId, nasta.id); }
        }
        if (s.autoFordela) this.molosFordela();
      }
    }
  }

  avslutaMolos() {
    for (const id of ["mol1", "mol2"]) { const f = this.fordon(id); if (f) { f.uppdrag = undefined; f.status = "ej tillgänglig"; } const n = this.ctx.nod(MOLOS_NOD[id]); if (n) n.igang = false; }
    for (const id of ["mol", "mol1", "mol2"]) { const r = this.res(id); if (r) { r.begaranStatus = "avslutad"; r.status = "reserv"; } }
  }

  satVader(w: Partial<Vader>, prognos?: { min: number; text: string }[]) { Object.assign(this.s.vader, w); if (prognos) this.s.prognos = prognos; }
}

// ---------- Utfall ----------
export function utfall(v: VinterState) {
  const perPrio = ([1, 2, 3] as Prio[]).map((p) => {
    const a = v.atgarder.filter((x) => x.prio === p);
    const svar = a.map((x) => x.svarstid), klar = a.map((x) => x.tidTillKlar);
    const medel = (xs: number[]) => (xs.length ? Math.round(xs.reduce((s, x) => s + x, 0) / xs.length) : null);
    const inomMal = a.length ? Math.round((a.filter((x) => x.tidTillKlar <= PRIO_REGLER[p].malMin).length / a.length) * 100) : null;
    const max = Math.max(0, ...v.strackor.filter((s) => s.prio === p && s.ansvar !== "TRV").map((s) => v.maxSnodjup[s.id] ?? 0));
    return { prio: p, antal: a.length, medelSvar: medel(svar), maxSvar: svar.length ? Math.max(...svar) : null, medelKlar: medel(klar), inomMal, maxSnodjup: Math.round(max * 10) / 10 };
  });
  const el = v.omraden.filter((o) => o.antalAvbrott > 0).map((o) => ({ namn: o.namn, min: o.totalMin, pagar: o.avbrott }));
  const b = (t: Begaran["typ"]) => v.begaran.find((x) => x.typ === t);
  const hv = b("hemvarnet"), mo = b("molos");
  return {
    perPrio, el,
    hemvarnet: hv ? { begard: hv.begard, paPlats: hv.paPlats, ledtid: hv.paPlats != null ? hv.paPlats - hv.begard : null } : null,
    molos: mo ? { begard: mo.begard, paPlats: mo.paPlats, ledtid: mo.paPlats != null ? mo.paPlats - mo.begard : null } : null,
    rojt: (() => { const m: Record<string, number> = {}; for (const g of v.ledningsgator) for (const [k, x] of Object.entries(g.rojtAv)) m[k] = (m[k] ?? 0) + x; return Object.entries(m).map(([resId, kmR]) => ({ resId, km: Math.round(kmR * 10) / 10 })); })(),
    molosRapporter: v.molosRapporter.length,
    lan: v.lan.map((l) => ({ ...l, ledtid: l.levererad != null ? l.levererad - l.begard : null })),
    kmAtgardade: Math.round(v.atgarder.reduce((s, a) => s + a.km, 0) * 10) / 10,
  };
}

// ---------- Manus för vinterövningen ----------
export const MANUS: Steg[] = [
  { minut: 0, rubrik: "Övningen startar", gor: (e) => { e.satVader({ temp: -2, snoCmH: 0.4, vind: 5, nederbord: "snö", vagyta: "Tunt snölager" }, [{ min: 60, text: "Kraftigt snöfall 3–4 cm/h, ökande vind" }, { min: 300, text: "Avtagande snöfall" }, { min: 360, text: "Uppehåll, sjunkande temperatur, stor halkrisk" }]); e.logg("SYSTEM", "Vinterövning Mölndal startar. Väder och prognos är simulerade (planerat: SMHI öppna data och Trafikverkets VViS)."); } },
  { minut: 20, rubrik: "Varning för snöfall (simulerad)", gor: (e) => { e.satVader({ varning: "Gul varning: kraftigt snöfall (simulerad)" }); e.logg("SYSTEM", "Simulerad vädervarning: kraftigt snöfall och hård vind under förmiddagen."); } },
  { minut: 50, rubrik: "Snöovädret slår till", gor: (e) => { e.satVader({ temp: -4, snoCmH: 3.5, vind: 13, vagyta: "Snö, snömodd", varning: "Orange varning: snöoväder (simulerad)" }); e.logg("SYSTEM", "Snöovädret slår till: 3–4 cm/h och 13 m/s. Prioriterad snöröjning enligt prioklasserna."); } },
  { minut: 95, rubrik: "Buss fast i backe på busstråket", gor: (e) => { e.handelse({ rubrik: "Buss fast i backe, busstråket mot Kållered", text: "Ledbuss har fastnat och blockerar ett körfält.", kommuner: ["Mölndal"], gemensam: false, lon: 12.0356, lat: 57.6312 }); e.specialUppdrag("v8", "lyft", "Bärga fastkörd buss på busstråket (kranbil)", 12.0356, 57.6312, 45); } },
  { minut: 125, rubrik: "Strömavbrott i Lindome och Hällesåker", gor: (e) => { e.startaAvbrott(["LIN", "HAL"], "träd över ledningar under snöovädret (övning)", { LIN: "me1", HAL: "me2" }); e.rojUppdrag("me1", "L1"); e.rojUppdrag("me2", "L4"); } },
  { minut: 140, rubrik: "Öppna TP Streteredsskolan och värmestuga Hällesåker", beslut: true, gor: (e) => { e.oppnaTP("tp2", "öppen", 35); e.oppnaTP("vs1", "öppen", 12); e.oppnaTP("vs2", "öppen", 18); } },
  { minut: 150, rubrik: "Begär stöd från Hemvärnet (Bv 206)", beslut: true, gor: (e) => e.begar("hemvarnet", "Bandvagn 206 för hemtjänstbesök och sjuktransport i strömlösa Hällesåker där vägarna är svårframkomliga") },
  { minut: 160, rubrik: "Mölndal Energi avropar MOLOS (två grupper)", gor: (e) => e.begar("molos", "två grupper med bandvagnar och terrängfordon för röjning av ledningsgator i Lindome och Hällesåker samt samband via FRO-nätet") },
  { minut: 175, rubrik: "Begär reservkraftverk från Härryda", beslut: true, gor: (e) => e.begarLan("g2", "Reservkraft till värmestugan i Hällesåker") },
  { minut: 230, rubrik: "Gemensam händelse: trafikstopp på väg 40", gor: (e) => { e.handelse({ rubrik: "Trafikstopp väg 40 vid Mölnlycke", text: "Flera lastbilar har kört fast. Trafikverket leder på vägen; kommunerna samordnar omledning och stöd.", kommuner: ["Härryda", "Göteborg", "Mölndal", "Trafikverket"], gemensam: true, lon: 12.11, lat: 57.66 }); } },
  { minut: 240, rubrik: "Låna ut kranbil till Härryda", beslut: true, gor: (e) => e.lanaUt("v9", "Härryda kommun", "Bärgning vid trafikstoppet på väg 40") },
  { minut: 265, rubrik: "Gemensam händelse: E6 trafikstopp vid Lindome", gor: (e) => { e.handelse({ rubrik: "E6 trafikstopp vid Lindome mot Kungsbacka", text: "Fastkörda fordon i uppförsbacke. Påverkar trafik till Kungsbacka och Göteborg.", kommuner: ["Mölndal", "Kungsbacka", "Göteborg", "Trafikverket"], gemensam: true, lon: 12.065, lat: 57.565 }); } },
  { minut: 270, rubrik: "Begär vägsalt från Kungsbacka", beslut: true, gor: (e) => e.begarLan("g3", "Saltlagret räcker inte när halkan ökar") },
  { minut: 280, rubrik: "Begär hjullastare från Göteborg", beslut: true, gor: (e) => e.begarLan("g1", "Förstärkt snöröjning prio 2–3") },
  { minut: 300, rubrik: "Snöfallet avtar", gor: (e) => e.satVader({ snoCmH: 1, temp: -5, vind: 8, varning: "Gul varning: halka (simulerad)" }) },
  { minut: 330, rubrik: "Underkylt regn i Lindome", gor: (e) => { e.satVader({ nederbord: "underkylt regn", temp: -1, snoCmH: 0, vagyta: "Isbark" }); e.logg("SYSTEM", "LARM: underkylt regn – risk för isbark. Saltning och sandning prioriteras."); } },
  { minut: 350, rubrik: "Uppehåll och sjunkande temperatur", gor: (e) => { e.satVader({ nederbord: "uppehåll", temp: -8, snoCmH: 0, vind: 4, vagyta: "Packad snö och is" }); e.avslutaHandelse("Buss fast"); } },
  { minut: 380, rubrik: "Väg 40 öppnas igen", gor: (e) => e.avslutaHandelse("Trafikstopp väg 40") },
  { minut: 400, rubrik: "E6 öppnas igen", gor: (e) => e.avslutaHandelse("E6 trafikstopp") },
  { minut: 500, rubrik: "Återställning", beslut: true, gor: (e) => {
    for (const id of ["tp2", "vs1", "vs2"]) e.oppnaTP(id, id === "tp2" ? "förberedd" : "stängd", 0);
    for (const l of e.s.lan) if (l.status === "levererad" || (l.riktning === "ut" && l.status === "beviljad")) e.aterlamna(l.id);
    for (const l of e.s.lan) if (l.riktning === "in" && (l.status === "begärd" || l.status === "beviljad")) { l.status = "återlämnad"; e.logg("RESURS", "Begäran om " + (e.res(l.resId)?.namn ?? l.resId) + " återkallas – behovet har upphört."); }
    const stromlost = e.s.omraden.some((o) => o.avbrott);
    for (const b of e.s.begaran) if (b.status !== "avslutad") {
      if (b.typ === "molos" && stromlost) { e.logg("RESURS", "MOLOS-insatsen fortsätter – det finns fortfarande strömlösa områden."); continue; }
      b.status = "avslutad"; e.logg("RESURS", (b.typ === "hemvarnet" ? "Hemvärnets stöd" : "MOLOS-insatsen") + " avslutas.");
      if (b.typ === "molos") e.avslutaMolos();
    }
    for (const id of ["hv", "bv"]) { const r = e.res(id); if (r) { r.begaranStatus = "avslutad"; r.status = "reserv"; } }
    e.satVader({ varning: undefined, vagyta: "Saltad/sandad" });
    e.logg("SYSTEM", "Återställning: värmestugor stängs, lånade resurser återlämnas och stödet avslutas.");
  } },
  { minut: 540, rubrik: "Övningen slut", gor: (e) => { e.s.slut = true; e.s.spelar = false; e.logg("SYSTEM", "Vinterövningen är slut. Se utfallet under Vinterövning."); } },
];
