// Demoscenario: Exempelkommun (fiktiv). Långvarigt strömavbrott och störda mobilnät.
import type { ModemConfig, NetNode, Resurs, Arbetsorder, Trygghetspunkt, ModemTyp } from "./model";
import { MODEMTYPER } from "./model";
import type { NetFel, NetInst } from "./net";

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

// Fiktiva taktiska anrop. Byt mot er egen anropssignal i "Modem och gränssnitt".
export function startNoder(): NetNode[] {
  return [
    { id: "KH", kod: "KH", namn: "Kommunhuset Storbacka (krisledning)", typ: "kommunhus", x: 20, y: 15, repeterar: true, igang: true, modem: [ip("fast"), dw("BVKH-1"), mc("BVKH-2"), vara("BVKH")] },
    { id: "FRO1", kod: "FRO1", namn: "FRO-stationen Storbacka", typ: "fro", x: 25, y: 13, repeterar: true, igang: true, modem: [ip("fast"), dw("BVFRO1-1"), dw("BVFRO1-2", "9600", 8011), vara("BVFRO1"), varafm("BVFRO1-4")] },
    { id: "FRO2", kod: "FRO2", namn: "FRO mobil sambandsstation Norrvik", typ: "fro", x: 7, y: 8, repeterar: true, igang: true, modem: [kpc("BVFRO2-1"), vara("BVFRO2")] },
    { id: "R1", kod: "R1", namn: "Mast Tallmohöjden", typ: "repeater", x: 12, y: 9, repeterar: true, igang: true, modem: [dw("BVR1-1"), dw("BVR1-2", "9600", 8011), mc("BVR1-3")] },
    { id: "R2", kod: "R2", namn: "Mast Kvarnberget", typ: "repeater", x: 30, y: 20, repeterar: true, igang: true, modem: [kpc("BVR2-1"), mc("BVR2-2")] },
    { id: "R3", kod: "R3", namn: "LoRa-repeater Lillsjö vattentorn", typ: "repeater", x: 14, y: 20, repeterar: true, igang: true, modem: [mc("BVR3-1")] },
    { id: "TP1", kod: "TP1", namn: "Trygghetspunkt Norrviks skola", typ: "trygghetspunkt", x: 8, y: 4, repeterar: false, igang: true, modem: [mc("BVTP1-1"), ip("mobil")] },
    { id: "TP2", kod: "TP2", namn: "Trygghetspunkt Åsby bygdegård", typ: "trygghetspunkt", x: 34, y: 8, repeterar: false, igang: true, modem: [dw("BVTP2-1"), ip("mobil")] },
    { id: "TP3", kod: "TP3", namn: "Trygghetspunkt Lillsjö kyrka", typ: "trygghetspunkt", x: 7, y: 25, repeterar: false, igang: true, modem: [mc("BVTP3-1")] },
    { id: "VV", kod: "VV", namn: "Kvarnbo vattenverk", typ: "vattenverk", x: 38, y: 25, repeterar: false, igang: true, modem: [ip("fast"), kpc("BVVV-1"), varafm("BVVV-2")] },
    { id: "EV", kod: "EV", namn: "Hagabergs värmeverk", typ: "elverk", x: 24, y: 22.5, repeterar: false, igang: true, modem: [ip("fast"), mc("BVEV-1")] },
    { id: "FE1", kod: "FE1", namn: "Fältenhet Teknik 1 (terrängbil)", typ: "faltenhet", x: 16, y: 18.5, repeterar: false, igang: true, modem: [mc("BVFE1-1"), ip("mobil")] },
    { id: "FE2", kod: "FE2", namn: "Fältenhet Hemvärn 2", typ: "faltenhet", x: 0.9, y: 7.5, repeterar: false, igang: true, modem: [dw("BVFE2-1"), mc("BVFE2-2")] },
    { id: "LST", kod: "LST", namn: "Länsstyrelsen (ca 120 km bort)", typ: "lansstyrelse", x: 42, y: 2, fjarranKm: 120, repeterar: false, igang: true, modem: [ip("fast"), vara("BVLST")] },
  ];
}

export function startFel(): NetFel {
  return { internetNere: false, mobilNere: false, storning: { IP: 0, LORA: 0, PKT1200: 0, PKT9600: 0, HF300: 0, VARAHF: 0, VARAFM: 0 }, sparradeLankar: [], sparradeNoder: [] };
}
export function startInst(): NetInst {
  return { bararPolicy: { IP: "till", LORA: "till", PKT1200: "till", PKT9600: "till", HF300: "till", VARAHF: "till", VARAFM: "till" }, maxHopp: 8, directForsok: 3, floodForsok: 3, lastFallback: true, hastighet: 1 };
}

export function startResurser(): Resurs[] {
  return [
    { id: "r1", kategori: "personal", namn: "FRO-operatörer, sambandsgrupp 1", antal: 4, status: "insatt", plats: "FRO-stationen Storbacka", nodId: "FRO1", kommentar: "Radiooperatörer + sambandsledare" },
    { id: "r2", kategori: "personal", namn: "FRO-operatörer, mobil station", antal: 2, status: "insatt", plats: "Norrvik", nodId: "FRO2", arEnhet: true, enhet: "FRO2" },
    { id: "r3", kategori: "personal", namn: "FRG Storbacka (frivillig resursgrupp)", antal: 12, status: "tillgänglig", plats: "Kommunhuset", nodId: "KH" },
    { id: "r4", kategori: "personal", namn: "Hemvärnsgrupp 2", antal: 8, status: "insatt", plats: "Västra delen", nodId: "FE2", arEnhet: true, enhet: "FE2" },
    { id: "r5", kategori: "personal", namn: "Tekniska förvaltningen, jourlag", antal: 3, status: "insatt", plats: "Fältenhet Teknik 1", nodId: "FE1", arEnhet: true, enhet: "FE1" },
    { id: "r6", kategori: "personal", namn: "Driftpersonal vattenverket", antal: 2, status: "insatt", plats: "Kvarnbo vattenverk", nodId: "VV", arEnhet: true, enhet: "VV" },
    { id: "r7", kategori: "personal", namn: "Driftpersonal värmeverket", antal: 2, status: "insatt", plats: "Hagabergs värmeverk", nodId: "EV", arEnhet: true, enhet: "EV" },
    { id: "r8", kategori: "personal", namn: "Hemtjänsten, krisgrupp", antal: 6, status: "tillgänglig", plats: "Kommunhuset", nodId: "KH" },
    { id: "f1", kategori: "fordon", namn: "Terrängbil Teknik 1", antal: 1, status: "insatt", plats: "Lillsjövägen", nodId: "FE1" },
    { id: "f2", kategori: "fordon", namn: "Tankbil diesel 5 m³ (avtal Åkeri Exempel AB)", antal: 1, status: "tillgänglig", plats: "Storbacka depå", nodId: "KH", kommentar: "Beredskapsavtal" },
    { id: "f3", kategori: "fordon", namn: "Lastbil med vattentankar", antal: 1, status: "reserv", plats: "Kvarnbo", nodId: "VV" },
    { id: "f4", kategori: "fordon", namn: "Minibuss (transport till trygghetspunkt)", antal: 2, status: "tillgänglig", plats: "Kommunhuset", nodId: "KH" },
    { id: "e1", kategori: "reservkraft", namn: "Elverk 60 kVA", antal: 1, status: "insatt", plats: "TP Norrviks skola", nodId: "TP1", brandstimmar: 14 },
    { id: "e2", kategori: "reservkraft", namn: "Elverk 30 kVA", antal: 1, status: "insatt", plats: "TP Åsby bygdegård", nodId: "TP2", brandstimmar: 31 },
    { id: "e3", kategori: "reservkraft", namn: "Elverk 250 kVA (fast)", antal: 1, status: "insatt", plats: "Kvarnbo vattenverk", nodId: "VV", brandstimmar: 22 },
    { id: "e4", kategori: "reservkraft", namn: "Elverk 10 kVA (mobilt)", antal: 2, status: "tillgänglig", plats: "Storbacka depå", nodId: "KH", brandstimmar: 48 },
    { id: "e5", kategori: "reservkraft", namn: "Elverk 100 kVA", antal: 1, status: "ur funktion", plats: "TP Lillsjö kyrka", nodId: "TP3", brandstimmar: 0, kommentar: "Startar inte – startbatteri?" },
    { id: "v1", kategori: "vatten", namn: "Nödvattentank 1 m³", antal: 6, status: "tillgänglig", plats: "Kvarnbo vattenverk", nodId: "VV" },
    { id: "v2", kategori: "vatten", namn: "Vattendunkar 10 l", antal: 400, status: "tillgänglig", plats: "Kommunhuset", nodId: "KH" },
    { id: "m1", kategori: "materiel", namn: "Filtar och tältsängar", antal: 120, status: "tillgänglig", plats: "Storbacka sporthall", nodId: "KH" },
    { id: "m2", kategori: "materiel", namn: "Diesel i dunk (20 l)", antal: 35, status: "tillgänglig", plats: "Storbacka depå", nodId: "KH" },
    { id: "m3", kategori: "materiel", namn: "Reservradio VHF (handburen)", antal: 10, status: "tillgänglig", plats: "FRO-stationen", nodId: "FRO1" },
  ];
}

export function startTP(): Trygghetspunkt[] {
  return [
    { id: "tp1", namn: "Norrviks skola", nodId: "TP1", oppen: "öppen", reservkraft: true, brandstimmar: 14, besokare: 46, kapacitet: 150, behov: ["Diesel inom 12 h", "Filtar"] },
    { id: "tp2", namn: "Åsby bygdegård", nodId: "TP2", oppen: "öppen", reservkraft: true, brandstimmar: 31, besokare: 18, kapacitet: 60, behov: [] },
    { id: "tp3", namn: "Lillsjö kyrka", nodId: "TP3", oppen: "förberedd", reservkraft: false, brandstimmar: 0, besokare: 0, kapacitet: 80, behov: ["Elverket startar inte"] },
    { id: "tp4", namn: "Storbacka sporthall", nodId: "KH", oppen: "öppen", reservkraft: true, brandstimmar: 40, besokare: 112, kapacitet: 300, behov: ["Personal kvällspass"] },
  ];
}

export function startOrdrar(t0: number): Arbetsorder[] {
  return [
    { id: "ao1", nr: 1, rubrik: "Kontrollera reservkraft Kvarnbo vattenverk", beskrivning: "Bekräfta drift och bränslenivå på fasta elverket.", prio: 2, enhetId: "r6", plats: "Kvarnbo vattenverk", status: "klar",
      historik: [{ status: "skapad", tid: t0 - 5400000, av: "Stab" }, { status: "skickad", tid: t0 - 5300000, av: "Stab" }, { status: "mottagen", tid: t0 - 5290000, av: "VV", via: "IP" }, { status: "påbörjad", tid: t0 - 5000000, av: "VV" }, { status: "klar", tid: t0 - 3600000, av: "VV" }], meddelandeIds: [] },
    { id: "ao2", nr: 2, rubrik: "Starta elverket vid TP Lillsjö kyrka", beskrivning: "Elverket startar inte. Ta med startbatteri och diesel.", prio: 1, enhetId: "r5", plats: "Lillsjö kyrka", status: "påbörjad",
      historik: [{ status: "skapad", tid: t0 - 2400000, av: "Stab" }, { status: "skickad", tid: t0 - 2390000, av: "Stab" }, { status: "mottagen", tid: t0 - 2380000, av: "FE1", via: "IP" }, { status: "påbörjad", tid: t0 - 1800000, av: "FE1" }], meddelandeIds: [] },
  ];
}
