import { Natverk, NetState, NetMsg, snabbasteVag, allaLankar, lankarMellan } from "../src/net";
import { startNoder, startFel, startInst, startResurser, startTP } from "../src/scenario";
import { koda, avkoda, byteLangd } from "../src/codec";
import { startVinter, VinterMotor, utfall, MANUS } from "../src/vinter";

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
const a = avkoda(koda({ typ: "AO", ref: "0007", prio: 1, fran: "KH", till: "SS", dtg: "151407", text: "Ploga P1 Göteborgsvägen" }));
ok(!!a && a.crcOk && a.text === "Ploga P1 Göteborgsvägen", "codec tur och retur");

ok(skicka("KH", "TP3").status === "kvitterad", "normalläge KH→TP3");
// Elavbrott i Lindome: mobil IP faller, fast IP med reservkraft fungerar
s.fel.stromAvbrott = ["LIN"];
const n = (id: string) => s.noder.find((x) => x.id === id)!;
ok(!lankarMellan(s, n("KH"), n("TP3")).some((l) => l.barare === "IP"), "elavbrott LIN: TP3 saknar IP");
ok(lankarMellan(s, n("KH"), n("VB")).some((l) => l.barare === "IP"), "elavbrott LIN: VB (reservkraft, fast IP) har IP");
const mA = skicka("KH", "TP3");
ok(mA.status === "kvitterad" && !mA.hopp.some((h) => h.ok && h.kind === "DATA" && h.barare === "IP" && h.till === "TP3"), "elavbrott LIN: KH→TP3 över radio");
s.fel.stromAvbrott = []; s.rutter = {};

s.fel.internetNere = true; s.fel.mobilNere = true;
console.log("   länkar utan IP:", allaLankar(s).length);
for (const x of s.noder) { if (x.id === "KH") continue; const v = snabbasteVag(s, "KH", x.id, "auto"); console.log("   KH→" + x.id + ": " + (v ? v.vag.join(",") + " " + Math.round(v.ms) + "ms" : "INGEN VÄG")); }
const m2 = skicka("KH", "TP3");
ok(m2.status === "kvitterad" && !m2.hopp.some((h) => h.ok && h.barare === "IP"), "internet nere: KH→TP3 över radio");
ok(!!s.rutter.KH?.TP3, "väg inlärd KH→TP3: " + s.rutter.KH?.TP3?.vag.join(","));
const m3 = skicka("KH", "TP3");
ok(m3.forsok[0].lage === "DIRECT" && m3.status === "kvitterad", "andra meddelandet går DIRECT");
const via = s.rutter.KH.TP3.vag[0];
if (via) {
  n(via).igang = false;
  const m4 = skicka("KH", "TP3");
  ok(m4.status === "kvitterad" && m4.forsok.some((f) => f.lage === "FLOOD"), "repeater " + via + " utslagen: omroutning via flood, ny väg " + s.rutter.KH?.TP3?.vag.join(","));
  n(via).igang = true;
}
ok(skicka("KH", "TP1").status === "kvitterad", "KH→TP1 utan IP");
ok(skicka("KH", "ENT").status === "kvitterad", "KH→ENT utan IP");
ok(skicka("KH", "FEME").status === "kvitterad", "KH→FEME utan IP");
const m5 = skicka("KH", "TP2", { manuellVag: ["FRO1"] });
ok(m5.status === "kvitterad" && m5.forsok[0].lage === "DIRECT" && (m5.levVag ?? []).join() === "FRO1", "manuell väg via FRO1");
ok(skicka("KH", "LST").status === "kvitterad", "KH→LST över HF/VHF");
ok(skicka("KH", "HAR").status === "kvitterad", "KH→HAR (Härryda) utan IP");
ok(skicka("KH", "KBA").status === "kvitterad", "KH→KBA (Kungsbacka) över HF");
ok(skicka("KH", "BV206").status === "kvitterad", "KH→BV206 utan IP");
{ const mm = skicka("TP3", "KH"); ok(mm.status === "kvitterad", "TP3→KH"); }
ok(skicka("KH", "TP2", { preset: "undvikhf" }).status === "kvitterad", "KH→TP2 undvik HF");
n("MOLOS").igang = true; n("MOLOS").x = 15; n("MOLOS").y = 12.5;
ok(skicka("ME", "MOLOS").status === "kvitterad", "ME→MOLOS när gruppen är på plats");
ok(skicka("KH", "R1").status === "kvitterad", "KH→R1 Hällesåker");

// ---- Vinterövningen headless ----
const res = startResurser(), tp = startTP(); let v = startVinter(); const noder = startNoder();
let msgN = 0, aoN = 0; const vl: string[] = [];
const vm = new VinterMotor(() => v, {
  logg: (_k, t) => vl.push(t), resurser: () => res, tp: () => tp, nod: (id) => noder.find((x) => x.id === id),
  skapaVinterAO: () => "ao" + (++aoN), aoStatus: () => {}, skickaText: () => "m" + (++msgN), msgStatus: () => "kvitterad", syncStrom: () => {},
});
vm.kor(560);
const u = utfall(v);
ok(v.slut, "vinterövningen körs till slut");
ok(u.perPrio[0].antal > 0, "P1-åtgärder: " + u.perPrio.map((p) => "P" + p.prio + " " + p.antal + " st, medel väntan " + p.medelSvar + " min, inom mål " + p.inomMal + " %").join("; "));
ok(u.el.length === 2 && u.el.every((e) => !e.pagar), "strömmen återställd: " + u.el.map((e) => e.namn + " " + e.min + " min").join(", "));
ok(u.hemvarnet?.ledtid != null, "Hemvärnet på plats efter " + u.hemvarnet?.ledtid + " min");
ok(u.molos?.ledtid != null, "MOLOS på plats efter " + u.molos?.ledtid + " min");
ok(v.lan.filter((l) => l.riktning === "in" && l.levererad != null).length === 3, "tre inlån levererade");
ok(v.lan.some((l) => l.riktning === "ut" && l.resId === "v9"), "kranbil utlånad till Härryda");
ok(v.lan.every((l) => l.status === "återlämnad"), "alla lån återlämnade vid återställning");
ok(v.handelser.filter((h) => h.gemensam).length === 2, "två gemensamma händelser");
ok(v.atgarder.length > 10, "åtgärder totalt: " + v.atgarder.length + ", km " + u.kmAtgardade);
ok(aoN > 10, "arbetsordrar skapade: " + aoN);
ok(v.ledningsgator.every((g) => g.status === "röjd"), "alla ledningsgator röjda: " + v.ledningsgator.map((g) => g.id + " " + Object.entries(g.rojtAv).map(([k, x]) => k + "=" + x.toFixed(1)).join("/")).join("; "));
ok(u.rojt.some((x) => x.resId.startsWith("mol") && x.km > 0), "MOLOS-grupperna har röjt: " + u.rojt.map((x) => x.resId + " " + x.km + " km").join(", "));
ok(v.molosRapporter.length >= 4, "MOLOS-lägesrapporter: " + v.molosRapporter.length);
ok(aoN > 10, "röjningsordrar ingår");
// Jämförelse: samma övning utan MOLOS
{
  const i = MANUS.findIndex((m) => m.rubrik.startsWith("Mölndal Energi avropar MOLOS")); const orig = MANUS[i].gor; MANUS[i].gor = () => {};
  const res2 = startResurser(), tp2 = startTP(); let v2 = startVinter(); const noder2 = startNoder();
  const vm2 = new VinterMotor(() => v2, { logg: () => {}, resurser: () => res2, tp: () => tp2, nod: (id) => noder2.find((x) => x.id === id), skapaVinterAO: () => "a", aoStatus: () => {}, skickaText: () => "m", msgStatus: () => "kvitterad", syncStrom: () => {} });
  vm2.kor(560); MANUS[i].gor = orig;
  const u2 = utfall(v2);
  console.log("   UTAN MOLOS: " + u2.el.map((e) => e.namn + " " + e.min + " min" + (e.pagar ? " (pågår vid övningens slut)" : "")).join(", "));
  console.log("   MED MOLOS:  " + u.el.map((e) => e.namn + " " + e.min + " min" + (e.pagar ? " (pågår)" : "")).join(", "));
  const hal = (x: typeof u) => x.el.find((e) => e.namn.startsWith("Hällesåker"))!.min;
  ok(hal(u) < hal(u2), "MOLOS kortar avbrottet i Hällesåker");
}
console.log("   lager:", JSON.stringify(v.lager), "fordon:", v.fordon.map((f) => f.resId + ":" + f.status).join(" "));
console.log(fel ? fel + " FEL" : "Alla tester OK");
if (fel) { console.log(logg.slice(-20).join("\n")); console.log(vl.slice(-40).join("\n")); }
