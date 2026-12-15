// Övningsscenario: Mölndal vintertid. Platser är verkliga orter och offentliga adresser, men
// fordon, anrop, sambandsplatser, elnät och händelser är EXEMPEL för övning – inte Mölndals stads,
// Mölndal Energis eller andra aktörers verkliga planering.
import type { ModemConfig, NetNode, Resurs, Arbetsorder, Trygghetspunkt, ModemTyp, NodTyp } from "./model";
import { MODEMTYPER } from "./model";
import type { NetFel, NetInst } from "./net";
import { km } from "./geo";

let mseq = 0;
export function nyttModem(typ: ModemTyp, anrop: string, over: Partial<ModemConfig> = {}): ModemConfig {
  const d = MODEMTYPER[typ];
  return { id: "m" + (++mseq) + Math.random().toString(36).slice(2, 6), typ, aktiv: true, anrop, granssnitt: d.granssnitt[0].namn, adress: d.granssnitt[0].standardAdress, hastighet: d.hastigheter[0].varde, ...over };
}
const dw = (anrop: string, hastighet = "1200", port = 8001) => nyttModem("direwolf", anrop, { hastighet, adress: "127.0.0.1:" + port });
const kpc = (anrop: string) => nyttModem("kpc3", anrop);
const mc = (anrop: string) => nyttModem("meshcore-kiss", anrop, { extra: "869,525 MHz · BW 250 · SF11 · CR 4/5" });
const vara = (anrop: string) => nyttModem("vara-hf", anrop);
const varafm = (anrop: string) => nyttModem("vara-fm", anrop, { adress: "127.0.0.1:8400/8401" });
const ip = (nat: "fast" | "mobil") => nyttModem("ip", "-", { ipNat: nat, granssnitt: "TCP/TLS" });

function nod(id: string, namn: string, typ: NodTyp, lon: number, lat: number, rep: boolean, modem: ModemConfig[], extra: Partial<NetNode> = {}): NetNode {
  const [x, y] = km(lon, lat);
  return { id, kod: id, namn, typ, x, y, lon, lat, repeterar: rep, igang: true, modem, ...extra };
}

// Fiktiva taktiska anrop (BV...). Byt mot er egen anropssignal i "Modem och gränssnitt".
export function startNoder(): NetNode[] {
  return [
    nod("KH", "Mölndals stadshus (stab)", "kommunhus", 12.0143, 57.6575, true, [ip("fast"), dw("BVKH-1"), mc("BVKH-2"), vara("BVKH")], { omrade: "CEN", reservkraft: true, adress: "Göteborgsvägen 11–17" }),
    nod("SS", "Stadsservice, depå och driftledning vinter", "depa", 12.0188, 57.6493, true, [ip("fast"), dw("BVSS-1"), mc("BVSS-2")], { omrade: "ABY", reservkraft: true, adress: "Skedebrogatan 1" }),
    nod("ME", "Mölndal Energi, driftcentral", "energi", 11.9957, 57.639, true, [ip("fast"), kpc("BVME-1"), vara("BVME"), varafm("BVME-3")], { omrade: "ABY", reservkraft: true, adress: "Aminogatan 21" }),
    nod("SJH", "Mölndals sjukhus", "sjukhus", 12.0109, 57.661, false, [ip("fast"), mc("BVSJH-1")], { omrade: "CEN", reservkraft: true }),
    nod("TP1", "TP Aktiviteten och Fässbergsskolan", "trygghetspunkt", 12.0038, 57.6556, false, [mc("BVTP1-1"), ip("mobil")], { omrade: "FAS", adress: "Frejagatan 1" }),
    nod("TP2", "TP Streteredsskolan och Streteredsbadet", "trygghetspunkt", 12.0759, 57.6074, false, [dw("BVTP2-1"), ip("mobil")], { omrade: "KAL", adress: "Ekgårdsvägen 6, Kållered" }),
    nod("TP3", "TP Almåshallen och Almåsskolan", "trygghetspunkt", 12.084, 57.577, false, [mc("BVTP3-1"), ip("mobil")], { omrade: "LIN", adress: "Sagbrovägen 30, Lindome" }),
    nod("VB", "Vård- och omsorgsboende Lindome (exempel)", "vardboende", 12.1028, 57.582, false, [mc("BVVB-1"), ip("fast")], { omrade: "LIN", reservkraft: true }),
    nod("FRO1", "FRO sambandsplats Kikås (exempel)", "fro", 12.0467, 57.6508, true, [ip("fast"), dw("BVFRO1-1"), dw("BVFRO1-2", "9600", 8011), vara("BVFRO1"), varafm("BVFRO1-4")], { omrade: "KIK", reservkraft: true }),
    nod("R1", "Repeater Hällesåker (exempel)", "repeater", 12.1895, 57.5996, true, [dw("BVR1-1"), mc("BVR1-2")], { omrade: "HAL" }),
    nod("R2", "Repeater Balltorp (exempel)", "repeater", 12.0205, 57.6298, true, [dw("BVR2-1"), dw("BVR2-2", "9600", 8011), mc("BVR2-3")], { omrade: "ABY" }),
    nod("R3", "Repeater Lindome (exempel)", "repeater", 12.06, 57.585, true, [kpc("BVR3-1"), mc("BVR3-2")], { omrade: "LIN" }),
    nod("ENT", "Entreprenör A, driftledning (exempel)", "entreprenor", 12.05, 57.615, false, [dw("BVENT-1"), ip("mobil")], { omrade: "KAL" }),
    nod("FEME", "Mölndal Energi felavhjälpning (fordon)", "faltenhet", 12.07, 57.6, false, [mc("BVFEME-1"), ip("mobil")], { omrade: "KAL" }),
    nod("BV206", "Hemvärnet, Bandvagn 206", "hemvarnet", 12.13, 57.645, false, [dw("BVHV-1"), mc("BVHV-2")]),
    nod("MOLOS", "MOLOS-grupp 1, bandvagnar (Svenska kraftnät/FRO)", "molos", 12.12, 57.655, true, [dw("BVMOL1-1"), mc("BVMOL1-2"), vara("BVMOL1"), varafm("BVMOL1-4")], { igang: false }),
    nod("MOLOS2", "MOLOS-grupp 2, terrängfordon (Svenska kraftnät/FRO)", "molos", 12.12, 57.655, true, [dw("BVMOL2-1"), mc("BVMOL2-2"), varafm("BVMOL2-3")], { igang: false }),
    nod("HAR", "Härryda kommun, krisledning (Mölnlycke)", "grannkommun", 12.1136, 57.6584, false, [ip("fast"), dw("BVHAR-1"), vara("BVHAR")], { reservkraft: true }),
    nod("GBG", "Göteborgs Stad, krisledning", "grannkommun", 11.9675, 57.7066, false, [ip("fast"), dw("BVGBG-1"), vara("BVGBG")], { reservkraft: true }),
    nod("KBA", "Kungsbacka kommun, krisledning", "grannkommun", 12.0788, 57.4889, false, [ip("fast"), vara("BVKBA")], { reservkraft: true }),
    nod("LST", "Länsstyrelsen Västra Götaland", "lansstyrelse", 11.9622, 57.7072, false, [ip("fast"), vara("BVLST")], { reservkraft: true }),
  ];
}

export function startFel(): NetFel {
  return { internetNere: false, mobilNere: false, storning: { IP: 0, LORA: 0, PKT1200: 0, PKT9600: 0, HF300: 0, VARAHF: 0, VARAFM: 0 }, sparradeLankar: [], sparradeNoder: [], stromAvbrott: [] };
}
export function startInst(): NetInst {
  return { bararPolicy: { IP: "till", LORA: "till", PKT1200: "till", PKT9600: "till", HF300: "till", VARAHF: "till", VARAFM: "till" }, maxHopp: 8, directForsok: 3, floodForsok: 3, lastFallback: true, hastighet: 1 };
}

// Alla vinterfordon nedan är Mölndals stads egna fordon (stadsserviceförvaltningen, bas Skedebrogatan 1).
// Anropen är neutrala exempel – inga verkliga registreringsnummer.
const EGEN = "Egna fordon, Mölndals stad", EA = "Entreprenör A (exempel)";
export function startResurser(): Resurs[] {
  return [
    // Egna fordon, Mölndals stad (Stadsservice, Skedebrogatan 1)
    { id: "v1", kategori: "fordon", namn: "Scania lastbil med plog och saltspridare", anrop: "MÖ-PLOG 11", agare: EGEN, antal: 1, status: "tillgänglig", plats: "Depå Skedebrogatan 1 (Stadsservice)", nodId: "SS", formagor: ["plog", "saltspridare"], arEnhet: true, enhet: "PLOG11" },
    { id: "v2", kategori: "fordon", namn: "Scania lastbil med plog och saltspridare", anrop: "MÖ-PLOG 12", agare: EGEN, antal: 1, status: "tillgänglig", plats: "Depå Skedebrogatan 1 (Stadsservice)", nodId: "SS", formagor: ["plog", "saltspridare"], arEnhet: true, enhet: "PLOG12" },
    { id: "v3", kategori: "fordon", namn: "Scania lastbil med plog och saltspridare", anrop: "MÖ-PLOG 13", agare: EGEN, antal: 1, status: "tillgänglig", plats: "Depå Skedebrogatan 1 (Stadsservice)", nodId: "SS", formagor: ["plog", "saltspridare"], arEnhet: true, enhet: "PLOG13", kommentar: "Föraren började sitt pass 4 h före övningsstart" },
    { id: "v4", kategori: "fordon", namn: "VW Transporter T6 med Hilltip-saltspridare", anrop: "MÖ-GC 21", agare: EGEN, antal: 1, status: "tillgänglig", plats: "Depå Skedebrogatan 1 (Stadsservice)", nodId: "SS", formagor: ["saltspridare", "sandspridare"], arEnhet: true, enhet: "GC21", kommentar: "Gång- och cykelvägar" },
    { id: "v5", kategori: "fordon", namn: "Isuzu D-Max pickup med Hilltip-saltspridare", anrop: "MÖ-GC 22", agare: EGEN, antal: 1, status: "tillgänglig", plats: "Depå Skedebrogatan 1 (Stadsservice)", nodId: "SS", formagor: ["saltspridare", "sandspridare"], arEnhet: true, enhet: "GC22", kommentar: "Gång- och cykelvägar, trappor" },
    { id: "v6", kategori: "fordon", namn: "Volvo L70 lastmaskin med plog", anrop: "MÖ-LAST 31", agare: EGEN, antal: 1, status: "tillgänglig", plats: "Depå Skedebrogatan 1 (Stadsservice)", nodId: "SS", formagor: ["lastning", "plog"], arEnhet: true, enhet: "LAST31" },
    { id: "v7", kategori: "fordon", namn: "Valtra traktor med plog och sandspridare", anrop: "MÖ-TRAK 32", agare: EGEN, antal: 1, status: "tillgänglig", plats: "Depå Skedebrogatan 1 (Stadsservice)", nodId: "SS", formagor: ["plog", "sandspridare"], arEnhet: true, enhet: "TRAK32" },
    { id: "v8", kategori: "fordon", namn: "Scania kranbil", anrop: "MÖ-KRAN 41", agare: EGEN, antal: 1, status: "tillgänglig", plats: "Depå Skedebrogatan 1 (Stadsservice)", nodId: "SS", formagor: ["lyft", "lastning"], arEnhet: true, enhet: "KRAN41" },
    { id: "v9", kategori: "fordon", namn: "Scania kranbil", anrop: "MÖ-KRAN 42", agare: EGEN, antal: 1, status: "tillgänglig", plats: "Depå Skedebrogatan 1 (Stadsservice)", nodId: "SS", formagor: ["lyft", "lastning"], arEnhet: true, enhet: "KRAN42" },
    // Entreprenör (avtal, exempel) – hålls åtskild från stadens egna fordon
    { id: "ea1", kategori: "fordon", namn: "Entreprenör A: traktor med plog och sandspridare (exempel)", anrop: "ENT-A 51", agare: EA, antal: 1, status: "tillgänglig", plats: "Entreprenörens bas, Kållered (exempel)", nodId: "ENT", formagor: ["plog", "sandspridare"], arEnhet: true, enhet: "ENTA51" },
    { id: "ea2", kategori: "fordon", namn: "Entreprenör A: hjullastare med plog (exempel)", anrop: "ENT-A 52", agare: EA, antal: 1, status: "tillgänglig", plats: "Entreprenörens bas, Kållered (exempel)", nodId: "ENT", formagor: ["plog", "lastning"], arEnhet: true, enhet: "ENTA52" },
    // Hemvärnet – begäran om stöd, ingen direkt styrning
    { id: "hv", kategori: "organisation", namn: "Hemvärnet (Försvarsmakten)", organisation: "Hemvärnet", antal: 1, status: "reserv", plats: "–", kraverBegaran: "hemvarnet", begaranStatus: "ej begärd", kommentar: "Stöd begärs enligt förordningen (2002:375) om Försvarsmaktens stöd till civil verksamhet. Hemvärnet leder sina egna resurser." },
    { id: "bv", kategori: "fordon", namn: "Bandvagn 206 (Hemvärnet)", anrop: "HV-BV 1", organisation: "Hemvärnet", antal: 1, status: "reserv", plats: "Mölnlycke (exempel)", nodId: "BV206", formagor: ["terräng", "sjuktransport"], kraverBegaran: "hemvarnet", begaranStatus: "ej begärd", arEnhet: true, enhet: "BV206", kommentar: "Terrängtransport, sjuktransport, framkomlighet i snö" },
    // MOLOS – Svenska kraftnäts beredskapsresurs, bemannad av FRO
    { id: "mol", kategori: "organisation", namn: "MOLOS – mobilt lednings- och sambandsstöd (Svenska kraftnät)", organisation: "Svenska kraftnät / FRO", antal: 1, status: "reserv", plats: "–", kraverBegaran: "molos", begaranStatus: "ej begärd", kommentar: "Avropas av elnätsföretaget via Svenska kraftnät. Kommunen samordnar men styr inte. Övningsexempel – ingen verifierad teknisk integration." },
    { id: "mol1", kategori: "fordon", namn: "MOLOS-grupp 1 – bandvagnar (övningsexempel)", anrop: "MOLOS 1", organisation: "Svenska kraftnät / FRO", antal: 1, status: "reserv", plats: "Uppställningsplats (exempel)", nodId: "MOLOS", formagor: ["terräng", "samband", "röjning ledningsgata"], kraverBegaran: "molos", begaranStatus: "ej begärd", arEnhet: true, enhet: "MOLOS1", kommentar: "Bemannas av FRO-utbildade operatörer. Röjer ledningsgator på uppdrag av Mölndal Energi." },
    { id: "mol2", kategori: "fordon", namn: "MOLOS-grupp 2 – terrängfordon (övningsexempel)", anrop: "MOLOS 2", organisation: "Svenska kraftnät / FRO", antal: 1, status: "reserv", plats: "Uppställningsplats (exempel)", nodId: "MOLOS2", formagor: ["terräng", "samband", "röjning ledningsgata"], kraverBegaran: "molos", begaranStatus: "ej begärd", arEnhet: true, enhet: "MOLOS2", kommentar: "Bemannas av FRO-utbildade operatörer. Röjer ledningsgator på uppdrag av Mölndal Energi." },
    // Mölndal Energi – roller, inga namn
    { id: "me0", kategori: "organisation", namn: "Mölndal Energi", organisation: "Mölndal Energi", antal: 1, status: "insatt", plats: "Aminogatan 21", nodId: "ME", kommentar: "Elnät och fjärrvärme (schematiskt i övningen)" },
    { id: "me1", kategori: "personal", anrop: "ME-EL 1", namn: "Felavhjälpning el, lag 1", organisation: "Mölndal Energi", antal: 2, status: "tillgänglig", plats: "Driftcentralen", nodId: "FEME", formagor: ["felavhjälpning el", "röjning ledningsgata"], arEnhet: true, enhet: "MEEL1" },
    { id: "me2", kategori: "personal", anrop: "ME-EL 2", namn: "Felavhjälpning el, lag 2", organisation: "Mölndal Energi", antal: 2, status: "tillgänglig", plats: "Driftcentralen", nodId: "FEME", formagor: ["felavhjälpning el", "röjning ledningsgata"], arEnhet: true, enhet: "MEEL2" },
    { id: "me3", kategori: "personal", namn: "Fjärrvärmejour", organisation: "Mölndal Energi", antal: 2, status: "tillgänglig", plats: "Driftcentralen", nodId: "ME", formagor: ["fjärrvärme"] },
    { id: "me4", kategori: "personal", namn: "Driftcentral (operatörer)", organisation: "Mölndal Energi", antal: 3, status: "insatt", plats: "Aminogatan 21", nodId: "ME" },
    // Övrigt
    { id: "p1", kategori: "personal", namn: "FRO-operatörer, sambandsgrupp", organisation: "FRO", antal: 4, status: "insatt", plats: "FRO sambandsplats Kikås (exempel)", nodId: "FRO1" },
    { id: "p2", kategori: "personal", namn: "Hemtjänstens krisgrupp", antal: 6, status: "tillgänglig", plats: "Stadshuset", nodId: "KH" },
    { id: "p3", kategori: "personal", namn: "Förare vinter, reservpool", antal: 3, status: "reserv", plats: "Depå Skedebrogatan 1", nodId: "SS", kommentar: "Avlöser förare som når passgräns" },
    { id: "e1", kategori: "reservkraft", namn: "Elverk 60 kVA (mobilt)", antal: 1, status: "tillgänglig", plats: "Depå Skedebrogatan 1", nodId: "SS", brandstimmar: 24, formagor: ["reservkraft"] },
    { id: "e2", kategori: "reservkraft", namn: "Elverk 30 kVA (mobilt)", antal: 1, status: "tillgänglig", plats: "Depå Skedebrogatan 1", nodId: "SS", brandstimmar: 20, formagor: ["reservkraft"] },
    { id: "m1", kategori: "materiel", namn: "Filtar och tältsängar", antal: 150, status: "tillgänglig", plats: "Depå Skedebrogatan 1", nodId: "SS" },
    { id: "w1", kategori: "vatten", namn: "Vattendunkar 10 l", antal: 300, status: "tillgänglig", plats: "Depå Skedebrogatan 1", nodId: "SS" },
    // Grannkommunernas lånbara resurser (exempel)
    { id: "g1", kategori: "fordon", namn: "Hjullastare med plog (Göteborgs Stad)", organisation: "Göteborgs Stad", antal: 1, status: "reserv", plats: "Göteborg", nodId: "GBG", formagor: ["lastning", "plog"], kraverBegaran: "grannkommun", lanStatus: "egen", arEnhet: true, enhet: "GBG-HL" },
    { id: "g2", kategori: "reservkraft", namn: "Reservkraftverk 100 kVA (Härryda kommun)", organisation: "Härryda kommun", antal: 1, status: "reserv", plats: "Mölnlycke", nodId: "HAR", brandstimmar: 30, formagor: ["reservkraft"], kraverBegaran: "grannkommun", lanStatus: "egen" },
    { id: "g3", kategori: "materiel", namn: "Vägsalt 20 t (Kungsbacka kommun)", organisation: "Kungsbacka kommun", antal: 20, status: "reserv", plats: "Kungsbacka", nodId: "KBA", kraverBegaran: "grannkommun", lanStatus: "egen" },
  ];
}

export function startTP(): Trygghetspunkt[] {
  const k = "molndal.se (trygghetspunkter)";
  return [
    { id: "tp1", namn: "Aktiviteten och Fässbergsskolan", nodId: "TP1", oppen: "förberedd", reservkraft: true, brandstimmar: 30, besokare: 0, kapacitet: 200, behov: [], typ: "trygghetspunkt", adress: "Frejagatan 1, Mölndal", omrade: "FAS", kalla: k },
    { id: "tp2", namn: "Streteredsskolan och Streteredsbadet", nodId: "TP2", oppen: "förberedd", reservkraft: true, brandstimmar: 24, besokare: 0, kapacitet: 150, behov: [], typ: "trygghetspunkt", adress: "Ekgårdsvägen 6, Kållered", omrade: "KAL", kalla: k },
    { id: "tp3", namn: "Almåshallen och Almåsskolan", nodId: "TP3", oppen: "förberedd", reservkraft: false, brandstimmar: 0, besokare: 0, kapacitet: 150, behov: ["Saknar fast reservkraft i övningen"], typ: "trygghetspunkt", adress: "Sagbrovägen 30, Lindome", omrade: "LIN", kalla: k },
    { id: "vs1", namn: "Värmestuga Hällesåker (exempelplats)", nodId: "R1", oppen: "stängd", reservkraft: false, brandstimmar: 0, besokare: 0, kapacitet: 40, behov: [], typ: "värmestuga", omrade: "HAL", kalla: "Påhittad plats för övningen" },
    { id: "vs2", namn: "Värmestuga Lindome (exempelplats)", nodId: "R3", oppen: "stängd", reservkraft: false, brandstimmar: 0, besokare: 0, kapacitet: 40, behov: [], typ: "värmestuga", omrade: "LIN", kalla: "Påhittad plats för övningen" },
  ];
}

export function startOrdrar(_t0: number): Arbetsorder[] { return []; }
