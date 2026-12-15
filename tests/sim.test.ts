import { Natverk, NetState, NetMsg, snabbasteVag, allaLankar } from "../src/net";
import { startNoder, startFel, startInst } from "../src/scenario";
import { koda, avkoda, byteLangd } from "../src/codec";

function nytt(): NetState { return { noder: startNoder(), fel: startFel(), inst: startInst(), rutter: {}, meddelanden: [], simMs: 0 }; }
let fel = 0;
function ok(c: boolean, t: string) { console.log((c ? "OK   " : "FEL  ") + t); if (!c) fel++; }

const s = nytt();
const logg: string[] = [];
const net = new Natverk(() => s, { logg: (t) => logg.push(t), levererad: () => {}, kvitterad: () => {}, misslyckad: () => {} }, Number(process.argv[2] ?? 42));
let seq = 0;
function skicka(fran: string, till: string, extra: Partial<NetMsg> = {}) {
  const kodad = koda({ typ: "AO", ref: String(++seq).padStart(4, "0"), prio: 1, fran, till, dtg: "151200", text: "Testorder nummer " + seq + " med lite text för att likna en riktig arbetsorder" });
  const m: NetMsg = { id: "M" + seq, typ: "AO", fran, till, text: "t", kodad, bytes: byteLangd(kodad), skapad: s.simMs, status: "köad", forsok: [], hopp: [], preset: "auto", maxHopp: 8, dubbletter: 0, ...extra };
  s.meddelanden.unshift(m); net.skicka(m);
  net.korTill(s.simMs + 400000);
  const hopp = m.hopp.filter((h) => h.ok && h.kind === "DATA");
  console.log("   " + fran + "→" + till + ": " + m.status + " försök=" + m.forsok.map((f) => f.lage[0] + (f.utfall ?? "?")).join(",") + " väg=" + (m.levVag ?? []).join(",") + " bärare=" + [...new Set(hopp.map((h) => h.barare + "/" + h.modem))].join(" ") + " tid=" + ((m.kvitterad ?? 0) - m.skapad) / 1000 + "s");
  return m;
}
const a = avkoda(koda({ typ: "AO", ref: "0007", prio: 1, fran: "KH", till: "FE2", dtg: "151407", text: "Tanka elverket vid TP Norrvik" }));
ok(!!a && a.crcOk && a.text === "Tanka elverket vid TP Norrvik", "codec tur och retur");

ok(skicka("KH", "VV").status === "kvitterad", "normalläge KH→VV");
s.fel.internetNere = true; s.fel.mobilNere = true;
const lankar = allaLankar(s);
console.log("   länkar utan IP:", lankar.length);
for (const n of s.noder) { if (n.id === "KH") continue; const v = snabbasteVag(s, "KH", n.id, "auto"); console.log("   KH→" + n.id + ": " + (v ? v.vag.join(",") + " " + Math.round(v.ms) + "ms" : "INGEN VÄG")); }
const m2 = skicka("KH", "VV");
ok(m2.status === "kvitterad" && !m2.hopp.some((h) => h.ok && h.barare === "IP"), "internet nere: KH→VV över radio");
ok(!!s.rutter.KH?.VV, "väg inlärd KH→VV: " + s.rutter.KH?.VV?.vag.join(","));
const m3 = skicka("KH", "VV");
ok(m3.forsok[0].lage === "DIRECT" && m3.status === "kvitterad", "andra meddelandet går DIRECT");
const via = s.rutter.KH.VV.vag[0];
s.noder.find((n) => n.id === via)!.igang = false;
const m4 = skicka("KH", "VV");
ok(m4.status === "kvitterad" && m4.forsok.some((f) => f.lage === "FLOOD"), "repeater " + via + " utslagen: omroutning via flood, ny väg " + s.rutter.KH?.VV?.vag.join(","));
s.noder.find((n) => n.id === via)!.igang = true;
ok(skicka("KH", "TP1").status === "kvitterad", "KH→TP1 utan IP");
ok(skicka("KH", "FE2").status === "kvitterad", "KH→FE2 utan IP");
const m5 = skicka("KH", "FE2", { manuellVag: ["FRO2"] });
ok(m5.status === "kvitterad" && m5.forsok[0].lage === "DIRECT" && (m5.levVag ?? []).join() === "FRO2", "manuell väg via FRO2");
ok(skicka("KH", "LST").status === "kvitterad", "KH→LST över HF");
ok(skicka("FE1", "KH").status === "kvitterad", "FE1→KH");
{ const mm = skicka("TP3", "KH"); ok(mm.status === "kvitterad", "TP3→KH"); if (mm.status !== "kvitterad") console.log(mm.hopp.map(h=>h.kind+":"+h.fran+">"+h.till+"/"+h.barare+(h.ok?"":"X")+"#"+h.forsok).join(" ")); }
ok(skicka("KH", "TP2", { preset: "undvikhf" }).status === "kvitterad", "KH→TP2 undvik HF");
console.log(fel ? fel + " FEL" : "Alla tester OK");
if (fel) { console.log(logg.slice(-30).join("\n")); }
