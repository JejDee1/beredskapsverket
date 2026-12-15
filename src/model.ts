// Datamodell och konstanter för Beredskapsverket-simulatorn.

export type BearerId = "IP" | "LORA" | "PKT1200" | "PKT9600" | "HF300" | "VARAHF" | "VARAFM";

export interface BearerDef {
  id: BearerId;
  namn: string;
  kort: string;
  farg: string;
  rackviddKm: number;      // simulerad räckvidd
  bitarPerS: number;       // effektiv datatakt
  latensMs: number;        // fast fördröjning per hopp (uppkoppling, handskakning)
  txDelayMs: number;       // sändarens insvängningstid (TXDELAY)
  tillforlitlighet: number;// grundsannolikhet att ett paket kommer fram vid kort avstånd
  arq: boolean;            // egen ARQ (omsändning per länk) i modemet
  mtu: number;             // max bytes per ramen innan fragmentering
  radio: boolean;
  hf: boolean;
}

export const BEARERS: Record<BearerId, BearerDef> = {
  IP:      { id: "IP", namn: "IP (internet/mobilnät)", kort: "IP", farg: "#5FB0EA", rackviddKm: Infinity, bitarPerS: 200000, latensMs: 120, txDelayMs: 0, tillforlitlighet: 0.995, arq: true, mtu: 1400, radio: false, hf: false },
  LORA:    { id: "LORA", namn: "LoRa via MeshCore (869 MHz)", kort: "LoRa", farg: "#B07CFF", rackviddKm: 6, bitarPerS: 1100, latensMs: 40, txDelayMs: 60, tillforlitlighet: 0.95, arq: false, mtu: 184, radio: true, hf: false },
  PKT1200: { id: "PKT1200", namn: "VHF/UHF-packet 1200 Bd (AFSK)", kort: "1200", farg: "#3FD18A", rackviddKm: 9, bitarPerS: 1200, latensMs: 20, txDelayMs: 300, tillforlitlighet: 0.95, arq: false, mtu: 256, radio: true, hf: false },
  PKT9600: { id: "PKT9600", namn: "UHF-packet 9600 Bd (G3RUH)", kort: "9600", farg: "#F7C922", rackviddKm: 5, bitarPerS: 9600, latensMs: 20, txDelayMs: 150, tillforlitlighet: 0.9, arq: false, mtu: 256, radio: true, hf: false },
  HF300:   { id: "HF300", namn: "HF-packet 300 Bd (AFSK)", kort: "HF300", farg: "#FF8A65", rackviddKm: 400, bitarPerS: 300, latensMs: 60, txDelayMs: 400, tillforlitlighet: 0.6, arq: false, mtu: 128, radio: true, hf: true },
  VARAHF:  { id: "VARAHF", namn: "VARA HF (ARQ, 2300 Hz)", kort: "VARA HF", farg: "#FF5D5D", rackviddKm: 500, bitarPerS: 1500, latensMs: 2500, txDelayMs: 0, tillforlitlighet: 0.8, arq: true, mtu: 1024, radio: true, hf: true },
  VARAFM:  { id: "VARAFM", namn: "VARA FM (ARQ, wide)", kort: "VARA FM", farg: "#4DD0E1", rackviddKm: 9, bitarPerS: 12000, latensMs: 900, txDelayMs: 0, tillforlitlighet: 0.85, arq: true, mtu: 1024, radio: true, hf: false },
};
export const BEARER_LIST: BearerId[] = ["IP", "LORA", "PKT1200", "PKT9600", "HF300", "VARAHF", "VARAFM"];

// ---- Modem och gränssnitt ----
export type ModemTyp = "direwolf" | "kpc3" | "meshcore-kiss" | "vara-hf" | "vara-fm" | "ip";

export interface ModemConfig {
  id: string;
  typ: ModemTyp;
  aktiv: boolean;
  anrop: string;          // anropssignal / AX.25-adress
  granssnitt: string;     // t.ex. "KISS-TCP", "AGWPE", "Seriell"
  adress: string;         // t.ex. "127.0.0.1:8001" eller "COM3"
  hastighet: string;      // radiohastighet / läge, t.ex. "1200", "9600", "BW2300"
  extra?: string;         // fri inställning (frekvens, LoRa-parametrar)
  ipNat?: "fast" | "mobil";
}

export interface ModemTypDef {
  typ: ModemTyp;
  namn: string;
  kort: string;
  rekommenderad?: boolean;
  beskrivning: string;
  granssnitt: { namn: string; standardAdress: string }[];
  hastigheter: { varde: string; etikett: string; barare: BearerId }[];
  verkligDrivrutin: string;
}

export const MODEMTYPER: Record<ModemTyp, ModemTypDef> = {
  "direwolf": {
    typ: "direwolf", namn: "Direwolf (mjukvaru-TNC)", kort: "Direwolf", rekommenderad: true,
    beskrivning: "Mjukvarumodem/TNC av WB2OSZ som körs på en dator eller Raspberry Pi med ljudkort mot radion. Rekommenderat standardval: gratis, öppen källkod, flera hastigheter och både KISS och AGWPE.",
    granssnitt: [
      { namn: "KISS-TCP", standardAdress: "127.0.0.1:8001" },
      { namn: "AGWPE", standardAdress: "127.0.0.1:8000" },
      { namn: "KISS seriell (pty)", standardAdress: "/tmp/kisstnc" },
    ],
    hastigheter: [
      { varde: "1200", etikett: "1200 Bd AFSK (VHF/UHF)", barare: "PKT1200" },
      { varde: "9600", etikett: "9600 Bd G3RUH (UHF)", barare: "PKT9600" },
      { varde: "300", etikett: "300 Bd AFSK (HF)", barare: "HF300" },
    ],
    verkligDrivrutin: "KISS över TCP (standardport 8001, KISSPORT i direwolf.conf) eller AGWPE-protokollet (standardport 8000, AGWPORT). Webbläsaren kan inte öppna TCP-uttag, så en liten lokal brygga (t.ex. WebSocket ↔ TCP) behövs.",
  },
  "kpc3": {
    typ: "kpc3", namn: "Kantronics KPC-3+ (hårdvaru-TNC)", kort: "KPC-3",
    beskrivning: "Klassisk hårdvaru-TNC med 1200 Bd AFSK (Bell 202) mot VHF/UHF-radio. Styrs i KISS-läge via serieport.",
    granssnitt: [{ namn: "KISS seriell", standardAdress: "COM3 9600 8N1" }],
    hastigheter: [{ varde: "1200", etikett: "1200 Bd AFSK (VHF/UHF)", barare: "PKT1200" }],
    verkligDrivrutin: "Seriell KISS. TNC:n sätts i KISS-läge med kommandona INTFACE KISS och RESET, och lämnar KISS-läget med ramen C0 FF C0. Serieport via Web Serial (Chrome/Edge) eller via lokal brygga.",
  },
  "meshcore-kiss": {
    typ: "meshcore-kiss", namn: "MeshCore-nod som KISS-modem (LoRa)", kort: "MeshCore KISS",
    beskrivning: "En LoRa-kortdator flashad med MeshCores firmwareroll \"KISS Radio Modem\" (sedan v1.16). Kortet sköter LoRa-radion och kryptering, men ingen routing – den logiken ligger hos värddatorn, alltså här i Beredskapsverket.",
    granssnitt: [{ namn: "KISS seriell (USB)", standardAdress: "COM5 115200 8N1" }],
    hastigheter: [{ varde: "LoRa", etikett: "LoRa (t.ex. 869,525 MHz, BW 250 kHz, SF11, CR 4/5)", barare: "LORA" }],
    verkligDrivrutin: "Seriell KISS 115200 8N1. Data-ramar (0x00) med råa MeshCore-paket, max 255 byte. Radioinställningar (frekvens, bandbredd, SF, CR, effekt) sätts av värden via SetHardware (0x06) vid varje uppkoppling eftersom de inte sparas. Ett paket i taget. Web Serial är en möjlig väg.",
  },
  "vara-hf": {
    typ: "vara-hf", namn: "VARA HF (EA5HVK)", kort: "VARA HF",
    beskrivning: "Mjukvarumodem för HF med egen ARQ (omsändning). Används av t.ex. Winlink och VarAC. Bandbredd 500 eller 2300 Hz (2750 Hz kräver licens).",
    granssnitt: [{ namn: "TCP kommando/data", standardAdress: "127.0.0.1:8300/8301" }],
    hastigheter: [
      { varde: "BW2300", etikett: "BW2300 (standard)", barare: "VARAHF" },
      { varde: "BW500", etikett: "BW500 (smal)", barare: "VARAHF" },
    ],
    verkligDrivrutin: "TCP: kommandoport 8300 (MYCALL, LISTEN ON, BW2300, CONNECT A B, DISCONNECT) och dataport 8301 (kommandoport + 1). VARA körs på Windows (eller under Wine). Kräver lokal brygga från webbläsaren.",
  },
  "vara-fm": {
    typ: "vara-fm", namn: "VARA FM (EA5HVK)", kort: "VARA FM",
    beskrivning: "VARA-varianten för FM-radio på VHF/UHF, med ARQ och betydligt högre hastighet än 1200 Bd packet.",
    granssnitt: [{ namn: "TCP kommando/data", standardAdress: "127.0.0.1:8300/8301" }],
    hastigheter: [
      { varde: "WIDE", etikett: "Wide", barare: "VARAFM" },
      { varde: "NARROW", etikett: "Narrow", barare: "VARAFM" },
    ],
    verkligDrivrutin: "Samma TCP-gränssnitt som VARA HF (kommandoport 8300, dataport 8301 som standard). Körs VARA HF och VARA FM på samma dator måste den ena flyttas till andra portar.",
  },
  "ip": {
    typ: "ip", namn: "IP-anslutning", kort: "IP",
    beskrivning: "Vanlig nätverksanslutning: fast internet (fiber) eller mobilnät. Snabbast, men försvinner vid avbrott.",
    granssnitt: [{ namn: "TCP/TLS", standardAdress: "beredskapsverket.local:443" }],
    hastigheter: [{ varde: "IP", etikett: "IP", barare: "IP" }],
    verkligDrivrutin: "WebSocket/HTTPS direkt från webbläsaren. En riktig version synkar mellan noder när nätet finns och köar annars.",
  },
};

export function modemBarare(m: ModemConfig): BearerId {
  const def = MODEMTYPER[m.typ];
  return (def.hastigheter.find((h) => h.varde === m.hastighet) ?? def.hastigheter[0]).barare;
}

export function effektivBitrate(m: ModemConfig): number {
  const b = BEARERS[modemBarare(m)];
  if (m.typ === "vara-hf" && m.hastighet === "BW500") return 350;
  if (m.typ === "vara-fm" && m.hastighet === "NARROW") return 5000;
  return b.bitarPerS;
}

// ---- Noder i sambandsnätet ----
export type NodTyp = "kommunhus" | "trygghetspunkt" | "faltenhet" | "fro" | "repeater" | "vattenverk" | "elverk" | "lansstyrelse" | "depa" | "sjukhus" | "vardboende" | "energi" | "entreprenor" | "grannkommun" | "molos" | "hemvarnet";

export interface NetNode {
  id: string;
  kod: string;          // kort anrop/kod som syns på kartan, t.ex. "KH"
  namn: string;
  typ: NodTyp;
  x: number; y: number; // km på den schematiska kartan
  fjarranKm?: number;   // nod utanför kartan (avstånd till alla andra)
  omrade?: string;      // elnätsområde (Mölndal Energi, schematiskt)
  reservkraft?: boolean;// klarar elavbrott (IP-utrustning fortsätter fungera)
  lon?: number; lat?: number;
  adress?: string;
  repeterar: boolean;   // MeshCore: repeater (vidarebefordrar) eller klient (companion)
  igang: boolean;       // false = utslagen
  modem: ModemConfig[];
}

export const NODTYP_NAMN: Record<NodTyp, string> = {
  depa: "Depå / driftledning", sjukhus: "Sjukhus", vardboende: "Vård- och omsorgsboende", energi: "Mölndal Energi", entreprenor: "Entreprenör",
  grannkommun: "Grannkommun", molos: "MOLOS (Svenska kraftnät/FRO)", hemvarnet: "Hemvärnet",
  kommunhus: "Kommunhus / krisledning", trygghetspunkt: "Trygghetspunkt", faltenhet: "Fältenhet",
  fro: "FRO-station", repeater: "Repeater/mast", vattenverk: "Vattenverk", elverk: "Värme-/elverk", lansstyrelse: "Länsstyrelsen",
};

// ---- Verksamhetsdata ----
export type ResursKategori = "personal" | "fordon" | "reservkraft" | "vatten" | "materiel" | "organisation";
export type Formaga = "plog" | "saltspridare" | "sandspridare" | "lastning" | "lyft" | "terräng" | "sjuktransport" | "samband" | "felavhjälpning el" | "fjärrvärme" | "reservkraft" | "röjning ledningsgata";
export const FORMAGOR: Formaga[] = ["plog", "saltspridare", "sandspridare", "lastning", "lyft", "terräng", "sjuktransport", "samband", "felavhjälpning el", "fjärrvärme", "reservkraft", "röjning ledningsgata"];
export type ResursStatus = "tillgänglig" | "insatt" | "reserv" | "ur funktion";
export interface Resurs {
  id: string; kategori: ResursKategori; namn: string; enhet?: string; antal: number;
  status: ResursStatus; plats: string; nodId?: string; brandstimmar?: number; kommentar?: string;
  arEnhet?: boolean; // kan ta emot arbetsordrar
  formagor?: Formaga[];
  anrop?: string;          // neutralt anrop/ID (inga verkliga registreringsnummer)
  agare?: string;          // t.ex. "Stadsservice (egen regi)", "Entreprenör A (exempel)"
  organisation?: string;   // t.ex. "Hemvärnet", "Mölndal Energi", "Härryda kommun"
  kraverBegaran?: "hemvarnet" | "molos" | "grannkommun";
  begaranStatus?: "ej begärd" | "begärd" | "beviljad" | "på plats" | "avslutad" | "avslagen";
  lanStatus?: "egen" | "inlånad" | "utlånad";
  lanTill?: string;
}

export type AOStatus = "skapad" | "skickad" | "mottagen" | "påbörjad" | "klar";
export const AO_FLODE: AOStatus[] = ["skapad", "skickad", "mottagen", "påbörjad", "klar"];
export type Prio = 1 | 2 | 3;
export interface Arbetsorder {
  id: string; nr: number; rubrik: string; beskrivning: string; prio: Prio;
  enhetId: string; plats: string; status: AOStatus;
  historik: { status: AOStatus; tid: number; av: string; via?: string }[];
  meddelandeIds: string[];
}

export interface Trygghetspunkt {
  id: string; namn: string; nodId: string; oppen: "öppen" | "förberedd" | "stängd";
  reservkraft: boolean; brandstimmar: number; besokare: number; kapacitet: number; behov: string[];
  typ?: "trygghetspunkt" | "värmestuga"; adress?: string; omrade?: string; kalla?: string;
  senastRapport?: number;
}

export type LoggKat = "SYSTEM" | "ARBETSORDER" | "NÄT" | "RESURS" | "TP" | "ROLL" | "MODEM";
export interface LoggPost { nr: number; tid: number; simMs: number; kat: LoggKat; aktor: string; text: string; hash: string; }

export type Roll = "stab" | "falt" | "tp" | "fro";
export const ROLL_NAMN: Record<Roll, string> = { stab: "Krisledning / stab", falt: "Fältenhet", tp: "Trygghetspunkt", fro: "FRO-sambandsoperatör" };
