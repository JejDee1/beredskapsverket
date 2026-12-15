// Kompakt textformat för meddelanden i sambandsnätet ("BV1").
// Preliminärt – formatet förfinas när FRONET-manualen finns.
//
//   BV1 <TYP> <REF> <PRIO> <FRÅN>><TILL> <DDHHMM> <TEXT>*<CRC16>
//   ex: BV1 AO 0007 P1 KH>FE2 151407 Tanka elverket vid TP Norrvik*3F2A
//
// TYP: AO = arbetsorder, LR = lägesrapport, TX = fritext, KV = kvittens/statusändring
// CRC16-CCITT (0xFFFF) över allt före '*', som hex.

import type { MsgTyp } from "./net";

export function crc16(s: string) {
  const b = new TextEncoder().encode(s);
  let crc = 0xffff;
  for (const x of b) { crc ^= x << 8; for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff; }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export function dtg(simMs: number, start: number) {
  const d = new Date(start + simMs);
  const p = (n: number) => String(n).padStart(2, "0");
  return p(d.getDate()) + p(d.getHours()) + p(d.getMinutes());
}

export function koda(f: { typ: MsgTyp; ref: string; prio: number; fran: string; till: string; dtg: string; text: string }) {
  const text = f.text.replace(/[\r\n*]+/g, " ").trim();
  const kropp = "BV1 " + f.typ + " " + f.ref + " P" + f.prio + " " + f.fran + ">" + f.till + " " + f.dtg + " " + text;
  return kropp + "*" + crc16(kropp);
}

export function avkoda(s: string) {
  const m = /^BV1 (AO|LR|TX|KV) (\S+) P(\d) (\S+)>(\S+) (\d{6}) (.*)\*([0-9A-F]{4})$/.exec(s);
  if (!m) return null;
  const kropp = s.slice(0, s.lastIndexOf("*"));
  return { typ: m[1] as MsgTyp, ref: m[2], prio: Number(m[3]), fran: m[4], till: m[5], dtg: m[6], text: m[7], crcOk: crc16(kropp) === m[8] };
}

export function byteLangd(s: string) { return new TextEncoder().encode(s).length; }
