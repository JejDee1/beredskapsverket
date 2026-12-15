// Vintervyer: snöröjning, Mölndal Energi, samverkan med grannkommuner, övningsstyrning och MOLOS.
import React, { useState } from "react";
import { FORMAGOR, Formaga } from "../model";
import { Store } from "../store";
import { Karta, Legend, LagerVal, standardLager, strackFarg } from "./karta";
import { Chip, Panel, ladda } from "./util";
import { MeddelandeLista } from "./natverk";
import { MANUS, PRIO_REGLER, SKIFT_MAX_MIN, utfall, OVNINGSSTART, EGEN, MOLOS_NOD } from "../vinter";
import type { Resurs } from "../model";

const GRUPPER = [
  { id: "egen", namn: "Egna fordon, Mölndals stad (Stadsservice, Skedebrogatan 1)" },
  { id: "ent", namn: "Entreprenör (avtal, exempel)" },
  { id: "lan", namn: "Inlånat från grannkommun" },
  { id: "ext", namn: "Externa enheter – Mölndal Energi, MOLOS, Hemvärnet (styrs inte av kommunen)" },
];
export function grupp(r?: Resurs) { if (!r) return "ext"; if (r.agare === EGEN) return "egen"; if (r.agare?.startsWith("Entreprenör")) return "ent"; if (r.kraverBegaran === "grannkommun") return "lan"; if (r.organisation || r.kraverBegaran) return "ext"; return "kom"; }

const tt = (min: number) => { const h = Math.floor(min / 60), m = Math.round(min % 60); return h ? h + " h " + m + " min" : m + " min"; };
export function ovningsTid(st: Store) { return st.vm.tidText(); }

export function OvningsRad({ st }: { st: Store }) {
  const v = st.s.vinter;
  return (
    <div className="ovningsrad">
      <span className="ovtag">ÖVNING VINTER 27</span>
      <span>Övningstid <b className="mono">{new Date(OVNINGSSTART).toLocaleDateString("sv-SE", { weekday: "short", day: "numeric", month: "short" })} {st.vm.tidText()}</b> (T+{tt(v.minut)})</span>
      <button className="btn liten" disabled={v.slut} onClick={() => st.vinterSpela(!v.spelar)}>{v.spelar ? "❚❚ Pausa" : "▶ Spela"}</button>
      <label className="liten">Tempo <select value={v.tempo} onChange={(e) => st.vinterTempo(Number(e.target.value))}><option value={1}>1 min/s</option><option value={3}>3 min/s</option><option value={6}>6 min/s</option><option value={12}>12 min/s</option></select></label>
      <span className="mute liten">{v.vader.nederbord}, {v.vader.temp} °C, {v.vader.snoCmH} cm/h{v.vader.varning ? " · " + v.vader.varning : ""}</span>
      {v.forslag.length > 0 && <span className="gultext">{v.forslag.length} beslut väntar</span>}
      {v.slut && <span className="gultext">Övningen är slut</span>}
    </div>
  );
}

export function vinterLarm(st: Store) {
  const v = st.s.vinter; const ut: { niva: "rod" | "gul"; text: string }[] = [];
  if (v.vader.nederbord === "underkylt regn") ut.push({ niva: "rod", text: "Underkylt regn – risk för isbark (larmregel)" });
  if (v.vader.snoCmH >= 2) ut.push({ niva: "gul", text: "Snöintensitet " + v.vader.snoCmH + " cm/h (larmregel ≥ 2 cm/h)" });
  for (const x of v.strackor) {
    if (x.ansvar === "TRV") continue;
    if (x.snodjup >= 8 && x.prio === 1) ut.push({ niva: "rod", text: "Snödjup " + x.snodjup.toFixed(0) + " cm på P1-sträckan " + x.namn });
    if (x.behovSedan != null && !x.tilldelad && v.minut - x.behovSedan > 45) ut.push({ niva: x.prio === 1 ? "rod" : "gul", text: "P" + x.prio + " " + x.namn + " har väntat " + tt(v.minut - x.behovSedan) + " utan fordon" });
  }
  if (v.lager.salt < 6) ut.push({ niva: v.lager.salt < 2 ? "rod" : "gul", text: "Saltlager lågt: " + v.lager.salt.toFixed(1) + " t" });
  if (v.lager.diesel < 6) ut.push({ niva: "gul", text: "Diesellager lågt: " + v.lager.diesel.toFixed(1) + " m³" });
  for (const f of v.fordon) { const k = v.minut - f.skiftStart; if (k >= SKIFT_MAX_MIN - 60 && k < SKIFT_MAX_MIN && f.status !== "vila") ut.push({ niva: "gul", text: (st.resurs(f.resId)?.anrop ?? f.resId) + ": föraren närmar sig passgränsen (" + tt(k) + ")" }); }
  for (const o of v.omraden) if (o.avbrott) ut.push({ niva: "rod", text: "Strömavbrott " + o.namn + " sedan " + tt(v.minut - (o.avbrottStart ?? v.minut)) + " · ca " + o.sarbara + " hushåll med hemtjänst/trygghetslarm" });
  for (const t of st.s.tp) if (t.oppen === "öppen" && t.behov.some((b) => b.startsWith("Strömlöst"))) ut.push({ niva: "rod", text: (t.typ === "värmestuga" ? "" : "TP ") + t.namn + " är strömlös" });
  return ut;
}

function Stapel({ v, max, rod, text }: { v: number; max: number; rod: number; text: string }) {
  return <div className="tprad"><span>{text}</span><div className="stapel"><i style={{ width: Math.min(100, (v / max) * 100) + "%", background: v < rod ? "#FF5D5D" : "#3FD18A" }} /></div><b>{v.toFixed(1)}</b></div>;
}

export function VinterVy({ st }: { st: Store }) {
  const v = st.s.vinter;
  const [lager, setLager] = useState(standardLager("vinter"));
  const [vald, setVald] = useState<string | undefined>();
  const [formaga, setFormaga] = useState<Formaga | "">("");
  const valdS = v.strackor.find((x) => x.id === vald);
  const fordon = v.fordon.filter((f) => !formaga || st.resurs(f.resId)?.formagor?.includes(formaga));
  const exportCSV = () => ladda("uppfoljning-snorojning.csv", "tid;strack;namn;prio;fordon;agare;atgard;svarstid_min;tid_till_klar_min;slinga_km\n" + v.atgarder.map((a) => [st.vm.tidText(a.min), a.strackId, st.vm.strack(a.strackId).namn, a.prio, st.resurs(a.resId)?.anrop ?? a.resId, a.agare, a.typ, a.svarstid, a.tidTillKlar, a.km].join(";")).join("\n"), "text/csv");
  const exportGeo = () => ladda("uppfoljning-snorojning.geojson", JSON.stringify({ type: "FeatureCollection", features: v.strackor.map((x) => ({ type: "Feature", geometry: { type: "LineString", coordinates: x.pts }, properties: { id: x.id, namn: x.namn, prio: x.prio, ansvar: x.ansvar, snodjup_cm: Math.round(x.snodjup * 10) / 10, halka: Math.round(x.halka * 100) / 100, senast_plogad: x.senastPlog != null ? st.vm.tidText(x.senastPlog) : null, senast_saltad: x.senastSalt != null ? st.vm.tidText(x.senastSalt) : null, ovning: true } })) }, null, 1), "application/geo+json");
  return (
    <div className="natlayout">
      <div className="kartkol">
        <div className="kartram"><Karta st={st} lage="vinter" lager={lager} valjStrack={setVald} valdStrack={vald} /></div>
        <Legend lage="vinter" />
        <LagerVal lager={lager} satt={setLager} />
        <Panel titel="Sträckor och prioklasser">
          <div className="tabellram"><table className="tabell kompakt">
            <thead><tr><th>Sträcka</th><th>Prio</th><th>Ansvar</th><th>Snö</th><th>Halka</th><th>Status</th></tr></thead>
            <tbody>{v.strackor.map((x) => <tr key={x.id} className={vald === x.id ? "valdrad" : ""} onClick={() => setVald(x.id)}><td><b>{x.id}</b> {x.namn} <span className="mute liten">{x.ansvar !== "TRV" ? x.rutKm + " km" : ""}</span></td><td>P{x.prio}</td><td>{x.ansvar === "SS" ? "Egen regi" : x.ansvar === "ENT" ? "Entreprenör A" : "Trafikverket"}</td><td>{x.snodjup.toFixed(1)} cm</td><td>{Math.round(x.halka * 100)} %</td><td><i className="punkt" style={{ background: strackFarg(x) }} /> {x.ansvar === "TRV" ? "samordning" : x.tilldelad ? st.resurs(x.tilldelad)?.anrop : x.behovSedan != null ? "behov sedan " + st.vm.tidText(x.behovSedan) : "ok"}</td></tr>)}</tbody>
          </table></div>
          <ul className="liten mute">{([1, 2, 3] as const).map((p) => <li key={p}><b>P{p}</b>: start vid {PRIO_REGLER[p].startCm} cm, klart inom {tt(PRIO_REGLER[p].malMin)} – {PRIO_REGLER[p].text}</li>)}</ul>
          <p className="liten mute">Prioklasser, gränsvärden och sträckor är exempel för övningen – inte Mölndals stads verkliga vinterväghållningsplan. E6 och väg 40 är statliga vägar (Trafikverket) och visas bara för samordning.</p>
        </Panel>
      </div>
      <div className="sidokol">
        <Panel titel="Väder (simulerat)">
          <div className="nyckeltal">
            <div><b>{v.vader.temp} °C</b><span>temperatur</span></div><div><b>{v.vader.snoCmH} cm/h</b><span>{v.vader.nederbord}</span></div>
            <div><b>{v.vader.vind} m/s</b><span>vind</span></div><div className={v.vader.halkrisk === "hög" || v.vader.halkrisk === "mycket hög" ? "rodkant" : ""}><b>{v.vader.halkrisk}</b><span>halkrisk</span></div>
          </div>
          {v.vader.varning && <p className="gultext">{v.vader.varning}</p>}
          <ul className="liten">{v.prognos.map((p) => <li key={p.min}>{st.vm.tidText(p.min)}: {p.text}</li>)}</ul>
          <p className="liten mute">Väderdata är simulerade. <b>Planerat</b>: SMHI:s öppna data (prognoser och observationer) och Trafikverkets VViS (vägväderstationer). Inga externa anrop görs i den här versionen.</p>
        </Panel>
        <Panel titel="Larmregler vinter">
          <ul className="larm">{vinterLarm(st).map((l, i) => <li key={i} className={l.niva}>{l.text}</li>)}</ul>
          <p className="liten mute">Regler: snöintensitet ≥ 2 cm/h, snödjup ≥ 8 cm på P1, underkylt regn, väntan &gt; 45 min, salt &lt; 6 t, diesel &lt; 6 m³, förare nära passgräns ({SKIFT_MAX_MIN / 60} h, förenklat), strömavbrott.</p>
        </Panel>
        <Panel titel="Lager (depå Skedebrogatan, exempel)">
          <Stapel v={v.lager.diesel} max={20} rod={6} text="Diesel m³" /><Stapel v={v.lager.salt} max={40} rod={6} text="Salt t" /><Stapel v={v.lager.sand} max={40} rod={8} text="Sand t" />
        </Panel>
        <Panel titel="Fordon" extra={<label className="liten">Förmåga <select value={formaga} onChange={(e) => setFormaga(e.target.value as Formaga | "")}><option value="">alla</option>{FORMAGOR.map((f) => <option key={f}>{f}</option>)}</select></label>}>
          <label className="check liten"><input type="checkbox" checked={v.autoFordela} onChange={(e) => st.vinterAuto("autoFordela", e.target.checked)} /> Automatisk fördelning (prio, väntetid, närmaste fordon med rätt förmåga)</label>
          {valdS && <p className="liten">Vald sträcka: <b>{valdS.id} {valdS.namn}</b> (P{valdS.prio})</p>}
          <div className="tabellram"><table className="tabell kompakt">
            <thead><tr><th>Fordon</th><th>Status</th><th>Pass</th><th>Bränsle</th><th></th></tr></thead>
            <tbody>{GRUPPER.flatMap((gr) => { const fs = fordon.filter((f) => grupp(st.resurs(f.resId)) === gr.id); return fs.length ? [<tr key={gr.id} className="grupprad"><td colSpan={5}>{gr.namn}</td></tr>, ...fs.map((f) => { const r = st.resurs(f.resId); if (!r) return null; const extern = gr.id === "ext"; const pass = v.minut - f.skiftStart; return (
              <tr key={f.resId}><td><b>{r.anrop}</b> <span className="mute liten">{r.namn} · {r.agare ?? r.organisation}{r.lanStatus === "inlånad" ? " · inlånad" : ""}</span><div className="formagor">{r.formagor?.map((x) => <span key={x}>{x}</span>)}</div></td>
                <td>{f.status}{f.uppdrag && <div className="liten mute">{f.uppdrag.malText}</div>}</td>
                <td className={pass >= SKIFT_MAX_MIN - 60 ? "gultext" : ""}>{tt(Math.max(0, pass))}</td><td>{Math.round(f.bransle)} %</td>
                <td>{valdS && valdS.ansvar !== "TRV" && !extern && <button className="btn liten" onClick={() => st.vinterTilldela(f.resId, valdS.id)}>{f.status === "ledig" ? "Tilldela" : "Fördela om"}</button>}{f.uppdrag?.strackId && <button className="btn liten" onClick={() => st.vinterAterkalla(f.resId)}>Återkalla</button>}</td></tr>); })] : []; })}</tbody>
          </table></div>
          <p className="liten mute">Egna fordon, Mölndals stad (stadsserviceförvaltningen, bas Skedebrogatan 1) tar i första hand sträckor i egen regi, entreprenörens fordon sina avtalssträckor. Efter 30 min väntan får fordon fördelas om över ansvarsgränsen. Arbetsordrar går över sambandsnätet till depån (SS) eller entreprenören (ENT).</p>
        </Panel>
        <Panel titel={"Uppföljning plogning och halkbekämpning (" + v.atgarder.length + ")"} extra={<span><button className="btn liten" onClick={exportCSV}>CSV</button> <button className="btn liten" onClick={exportGeo}>GeoJSON</button></span>}>
          <div className="tabellram kort"><table className="tabell kompakt"><thead><tr><th>Tid</th><th>Sträcka</th><th>Fordon</th><th>Åtgärd</th><th>Väntan</th></tr></thead>
            <tbody>{[...v.atgarder].reverse().slice(0, 40).map((a, i) => <tr key={i}><td>{st.vm.tidText(a.min)}</td><td>{a.strackId} P{a.prio}</td><td>{st.resurs(a.resId)?.anrop}</td><td>{a.typ}</td><td>{tt(a.svarstid)}</td></tr>)}</tbody></table></div>
          <p className="liten mute">Egen uppföljningsfunktion för entreprenörer och egen regi (exporterbar). Positioner och tider är simulerade.</p>
        </Panel>
      </div>
    </div>
  );
}

export function EnergiVy({ st }: { st: Store }) {
  const v = st.s.vinter;
  const roller = st.s.resurser.filter((r) => r.organisation === "Mölndal Energi" && r.kategori !== "organisation");
  const ipNere = st.s.net.noder.filter((n) => n.omrade && (st.s.net.fel.stromAvbrott ?? []).includes(n.omrade));
  const mol = v.begaran.find((b) => b.typ === "molos");
  return (
    <div className="natlayout">
      <div className="kartkol"><div className="kartram"><Karta st={st} lage="energi" /></div><p className="liten mute">Elnätsområden, nätstationer (N1–N7) och fjärrvärmestråk är schematiska exempel – inte Mölndal Energis verkliga nät. Driftcentralen är placerad vid Mölndal Energis adress Aminogatan 21.</p></div>
      <div className="sidokol">
        <Panel titel="Elnät och fjärrvärme per område">
          <div className="tabellram"><table className="tabell kompakt"><thead><tr><th>Område</th><th>Kunder</th><th>Sårbara*</th><th>Fjv</th><th>Status</th></tr></thead>
            <tbody>{v.omraden.map((o) => <tr key={o.id} className={o.avbrott ? "rodrad" : ""}><td><b>{o.natstation}</b> {o.namn}</td><td>{o.kunder}</td><td>{o.sarbara}</td><td>{o.fjv ? (o.avbrott ? "påverkad" : "ja") : "–"}</td><td>{o.avbrott ? "AVBROTT sedan " + st.vm.tidText(o.avbrottStart ?? 0) + ", prognos " + st.vm.tidText(o.prognos ?? 0) : o.antalAvbrott ? "åter (" + tt(o.totalMin) + " avbrott)" : "normal drift"}</td></tr>)}</tbody></table></div>
          <p className="liten mute">*Aggregerat antal hushåll med hemtjänst eller trygghetslarm (påhittade siffror). Inga personuppgifter hanteras.</p>
        </Panel>
        <Panel titel="Ledningsgator (schematiska exempel)">
          <GatTabell st={st} />
          <p className="liten mute">Ett område får tillbaka strömmen när alla dess skadade ledningsgator är röjda och felavhjälpning/återinkoppling (30 min) är klar. Prognosen räknas om efter hur många lag och MOLOS-grupper som röjer och vädret.</p>
        </Panel>
        <Panel titel="Beredskapsroller Mölndal Energi (exempel)">
          <ul className="enkel">{roller.map((r) => { const f = v.fordon.find((x) => x.resId === r.id); return <li key={r.id}><b>{r.namn}</b> · {r.antal} pers · {f?.uppdrag ? f.status + ": " + f.uppdrag.malText : r.status}</li>; })}</ul>
          <p className="liten mute">Roller utan namn: felavhjälpning el, fjärrvärmejour och driftcentral.</p>
        </Panel>
        <Panel titel="Konsekvenser">
          <ul className="enkel">
            {st.s.tp.filter((t) => t.omrade && v.omraden.find((o) => o.id === t.omrade)?.avbrott).map((t) => <li key={t.id}>{t.typ === "värmestuga" ? "" : "TP "}{t.namn}: {t.oppen}, {t.reservkraft ? "reservkraft " + t.brandstimmar + " h" : <b className="rodtext">ingen reservkraft</b>}</li>)}
            {ipNere.map((n) => <li key={n.id}>Sambandsnod {n.kod}: {n.reservkraft ? "fast IP fungerar (reservkraft), mobil IP nere" : "IP nere – radio på batteri"}</li>)}
            {!v.omraden.some((o) => o.avbrott) && <li className="mute">Inga pågående avbrott.</li>}
          </ul>
        </Panel>
        <Panel titel="MOLOS (Svenska kraftnät/FRO)">
          <p>Status: <b>{mol ? mol.status : "inte avropad"}</b>{mol?.paPlats != null && " – på plats " + st.vm.tidText(mol.paPlats)}</p>
          <button className="btn" disabled={!!mol && mol.status !== "avslutad"} onClick={() => st.vinterBegar("molos")}>Mölndal Energi avropar MOLOS via Svenska kraftnät</button>
          <p className="liten mute">Avropet görs av elnätsföretaget via Svenska kraftnät. Kommunen informeras och samordnar men styr inte grupperna. Se fliken MOLOS i FRO-vyn. Övningsexempel – ingen verifierad teknisk integration.</p>
        </Panel>
      </div>
    </div>
  );
}

const KOMMUNER = ["Härryda kommun", "Göteborgs Stad", "Kungsbacka kommun"];
export function SamverkanVy({ st }: { st: Store }) {
  const v = st.s.vinter;
  const [valt, setValt] = useState<string | undefined>();
  const [till, setTill] = useState(KOMMUNER[0]);
  const lanbara = st.s.resurser.filter((r) => r.kraverBegaran === "grannkommun");
  const egna = st.s.resurser.filter((r) => ["v6", "v7", "v8", "v9", "e2"].includes(r.id));
  const hv = v.begaran.find((b) => b.typ === "hemvarnet");
  const grannNod: Record<string, string> = { "Härryda kommun": "HAR", "Göteborgs Stad": "GBG", "Kungsbacka kommun": "KBA" };
  return (
    <div className="tvakol">
      <div>
        <Panel titel="Gemensam lägesbild (simulerad)">
          <div className="tabellram"><table className="tabell kompakt"><thead><tr><th>Aktör</th><th>Samband</th><th>Läge</th></tr></thead><tbody>
            <tr><td><b>Mölndals stad</b></td><td>KH {st.nod("KH")?.igang ? "igång" : "nere"}</td><td>{v.strackor.filter((x) => x.behovSedan != null && x.ansvar !== "TRV").length} sträckor med behov · {v.omraden.filter((o) => o.avbrott).length} områden strömlösa · {st.s.tp.filter((t) => t.oppen === "öppen").length} TP/värmestugor öppna</td></tr>
            {KOMMUNER.map((k) => { const n = st.nod(grannNod[k]); const h = v.handelser.filter((x) => x.status === "aktiv" && x.kommuner.some((y) => k.startsWith(y))); return <tr key={k}><td><b>{k}</b></td><td>{n?.kod} {n?.igang ? "igång" : "nere"}</td><td>{h.length ? h.map((x) => x.rubrik).join("; ") : "Inga gemensamma händelser"}</td></tr>; })}
            <tr><td><b>Trafikverket</b></td><td>–</td><td>Ansvarar för E6 och väg 40 (statliga vägar). Samordning sker via respektive kommuns krisledning (simulerat).</td></tr>
          </tbody></table></div>
          <p className="liten mute">Grannkommunernas läge är simulerat för övningen. Kommungränserna på kartan är förenklade.</p>
        </Panel>
        <Panel titel="Gemensamma händelser över gränsen">
          {v.handelser.length === 0 && <p className="mute">Inga händelser ännu.</p>}
          {v.handelser.map((h) => <article key={h.id} className={"aokort " + (h.status === "aktiv" ? "prio1" : "")}><header><b>{st.vm.tidText(h.minut)}</b><h3>{h.rubrik}</h3><Chip s={h.status === "aktiv" ? "sänds" : "kvitterad"}>{h.status}</Chip></header><p className="liten">{h.text}</p><div className="liten mute">{h.gemensam ? "Gemensam: " + h.kommuner.join(", ") : "Mölndal"}{h.slutMin != null ? " · avslutad " + st.vm.tidText(h.slutMin) : ""}</div></article>)}
        </Panel>
        <Panel titel="Meddelanden till och från grannkommuner"><MeddelandeLista st={st} valt={valt} valj={setValt} filter={(m) => ["HAR", "GBG", "KBA", "BV206"].includes(m.till) || ["HAR", "GBG", "KBA"].includes(m.fran)} /></Panel>
      </div>
      <div>
        <Panel titel="Begära resurser (ömsesidig hjälp)">
          <ul className="enkel">{lanbara.map((r) => { const l = v.lan.find((x) => x.resId === r.id && x.status !== "återlämnad"); return <li key={r.id}><b>{r.namn}</b> <span className="mute">({r.organisation})</span> · {l ? l.status : "tillgänglig att begära"} {!l && <button className="btn liten" onClick={() => st.vinterLan(r.id)}>Begär lån</button>}</li>; })}</ul>
          <p className="liten mute">Begäran skickas som meddelande över sambandsnätet till grannkommunens krisledning. Villkor (kostnad, försäkring, ledning) regleras i verkligheten av avtal mellan kommunerna – här förenklat.</p>
        </Panel>
        <Panel titel="Låna ut egna resurser">
          <label className="liten">Till <select value={till} onChange={(e) => setTill(e.target.value)}>{KOMMUNER.map((k) => <option key={k}>{k}</option>)}</select></label>
          <ul className="enkel">{egna.map((r) => <li key={r.id}><b>{r.anrop ?? ""} {r.namn}</b> · {r.lanStatus === "utlånad" ? "utlånad till " + r.lanTill : <button className="btn liten" onClick={() => st.vinterLanaUt(r.id, till)}>Låna ut</button>}</li>)}</ul>
        </Panel>
        <Panel titel={"Lån (" + v.lan.length + ")"}>
          <div className="tabellram"><table className="tabell kompakt"><thead><tr><th>Resurs</th><th>Riktning</th><th>Status</th><th>Ledtid</th><th></th></tr></thead><tbody>
            {v.lan.map((l) => <tr key={l.id}><td>{st.resurs(l.resId)?.namn}</td><td>{l.riktning === "in" ? "från " + l.fran : "till " + l.till}</td><td>{l.status}</td><td>{l.levererad != null ? tt(l.levererad - l.begard) : "–"}</td><td>{l.status !== "återlämnad" && (l.status === "levererad" || l.riktning === "ut") && <button className="btn liten" onClick={() => st.vinterAterlamna(l.id)}>Återlämna</button>}</td></tr>)}
          </tbody></table></div>
        </Panel>
        <Panel titel="Hemvärnet – begäran om stöd">
          <p>Status: <b>{hv ? hv.status : "ingen begäran"}</b>{hv?.paPlats != null && " – Bv 206 på plats " + st.vm.tidText(hv.paPlats)}</p>
          <button className="btn" disabled={!!hv && hv.status !== "avslutad"} onClick={() => st.vinterBegar("hemvarnet")}>Skicka begäran om stöd</button>
          <p className="liten mute">Hemvärnet är en del av Försvarsmakten. Kommunen kan begära stöd enligt förordningen (2002:375) om Försvarsmaktens stöd till civil verksamhet – Försvarsmakten beslutar och leder sina resurser. Kommunen ger inga order direkt till Bv 206; i simulatorn visas bara uppdragets status.</p>
        </Panel>
      </div>
    </div>
  );
}

export function OvningVy({ st }: { st: Store }) {
  const v = st.s.vinter; const u = utfall(v);
  const msg = st.s.net.meddelanden; const fram = msg.filter((m) => m.status === "levererad" || m.status === "kvitterad").length, miss = msg.filter((m) => m.status === "misslyckad").length;
  const exportera = () => ladda("utfall-vinterovning.json", JSON.stringify({ ovning: "Vinter 27 – Mölndal (exempel)", tid: st.vm.tidText(), ...u, radio: { levererade: fram, misslyckade: miss } }, null, 1), "application/json");
  return (
    <div className="tvakol">
      <div>
        <Panel titel="Övningsstyrning">
          <div className="rad">
            <button className="btn prim" disabled={v.slut} onClick={() => st.vinterSpela(!v.spelar)}>{v.spelar ? "Pausa" : "Spela"}</button>
            <button className="btn" disabled={v.slut} onClick={() => st.vinterSteg(10)}>+10 min</button>
            <button className="btn" disabled={v.slut} onClick={() => st.vinterSteg(30)}>+30 min</button>
            <button className="btn" onClick={() => { if (confirm("Starta om övningen? Allt i den här webbläsaren nollställs.")) st.vinterOmstart(); }}>Starta om</button>
          </div>
          <label className="check liten"><input type="checkbox" checked={v.autoStab} onChange={(e) => st.vinterAuto("autoStab", e.target.checked)} /> Stabens beslut i manuset fattas automatiskt (avmarkera för att själv fatta besluten)</label>
          <label className="check liten"><input type="checkbox" checked={v.autoFordela} onChange={(e) => st.vinterAuto("autoFordela", e.target.checked)} /> Automatisk fördelning av snöröjning</label>
          {v.forslag.map((f) => <div key={f.id} className="forslag"><span>{st.vm.tidText(f.minut)} – <b>{f.text}</b></span><button className="btn prim liten" onClick={() => st.vinterForslag(f.id)}>Fatta beslut</button></div>)}
        </Panel>
        <Panel titel="Manus (steg för steg)">
          <ol className="manus">{MANUS.map((m, i) => <li key={i} className={i < v.nastaSteg ? "klar" : ""}><span className="mono">{st.vm.tidText(m.minut)}</span> {m.rubrik}{m.beslut && <span className="mute liten"> (stabsbeslut)</span>}</li>)}</ol>
          <p className="liten mute">Snöoväder → prioriterad snöröjning → strömavbrott → värmestugor → Bv 206 → MOLOS → lån mellan kommuner → gemensamma händelser på väg 40 och E6 → underkylt regn → återställning. Alla händelser är påhittade för övning.</p>
        </Panel>
      </div>
      <div>
        <Panel titel="Utfall" extra={<button className="btn liten" onClick={exportera}>Exportera</button>}>
          <div className="tabellram"><table className="tabell kompakt"><thead><tr><th>Prio</th><th>Åtgärder</th><th>Medel väntan</th><th>Max väntan</th><th>Medel till klar</th><th>Inom mål</th><th>Max snödjup</th></tr></thead>
            <tbody>{u.perPrio.map((p) => <tr key={p.prio}><td>P{p.prio}</td><td>{p.antal}</td><td>{p.medelSvar != null ? tt(p.medelSvar) : "–"}</td><td>{p.maxSvar != null ? tt(p.maxSvar) : "–"}</td><td>{p.medelKlar != null ? tt(p.medelKlar) : "–"}</td><td>{p.inomMal != null ? p.inomMal + " %" : "–"}</td><td>{p.maxSnodjup} cm</td></tr>)}</tbody></table></div>
          <ul className="enkel">
            {u.el.map((e) => <li key={e.namn}>Strömavbrott {e.namn}: <b>{tt(e.min)}</b>{e.pagar ? " (pågår)" : " till återställning"}</li>)}
            <li>Hemvärnet Bv 206: {u.hemvarnet ? (u.hemvarnet.ledtid != null ? "på plats " + tt(u.hemvarnet.ledtid) + " efter begäran" : "begärd, inte på plats") : "ingen begäran"}</li>
            <li>MOLOS: {u.molos ? (u.molos.ledtid != null ? "på plats " + tt(u.molos.ledtid) + " efter avrop" : "avropad, inte på plats") : "inte avropad"} · {u.molosRapporter} lägesrapporter</li>
            {u.rojt.length > 0 && <li>Röjda ledningsgator: {u.rojt.map((x) => (st.resurs(x.resId)?.anrop ?? x.resId) + " " + x.km + " km").join(", ")}</li>}
            {u.lan.map((l) => <li key={l.id}>Lån {l.riktning === "in" ? "från " + l.fran : "till " + l.till}: {st.resurs(l.resId)?.namn} – {l.status}{l.ledtid != null ? ", levererad efter " + tt(l.ledtid) : ""}</li>)}
            <li>Åtgärdade kilometer: {u.kmAtgardade} km</li>
            <li>Radiomeddelanden: {fram} framme, {miss} misslyckade{fram + miss ? " (" + Math.round((fram / (fram + miss)) * 100) + " %)" : ""}</li>
          </ul>
          <p className="liten mute">Utfallet beror på modellens antaganden (hastigheter, ledtider, väder) och är inte en bedömning av verklig förmåga.</p>
        </Panel>
      </div>
    </div>
  );
}

function GatTabell({ st, valjbar }: { st: Store; valjbar?: boolean }) {
  const v = st.s.vinter;
  return (
    <div className="tabellram"><table className="tabell kompakt"><thead><tr><th>Ledningsgata</th><th>Status</th><th>Kvar</th><th>Röjt av</th>{valjbar && <th>Tilldela</th>}</tr></thead><tbody>
      {v.ledningsgator.map((g) => (
        <tr key={g.id} className={g.status === "skadad" ? "rodrad" : ""}><td><b>{g.id}</b> {g.namn} <span className="mute liten">({v.omraden.find((o) => o.id === g.omrade)?.natstation})</span></td><td>{g.status}</td><td>{g.status === "hel" ? "–" : g.kvarKm.toFixed(1) + " km"}</td>
          <td className="liten">{Object.entries(g.rojtAv).map(([id, x]) => (st.resurs(id)?.anrop ?? id) + " " + x.toFixed(1) + " km").join(", ") || "–"}</td>
          {valjbar && <td>{(g.status === "skadad" || g.status === "röjs") && ["mol1", "mol2"].map((id) => { const f = v.fordon.find((x) => x.resId === id); return f && f.status !== "ej tillgänglig" && f.uppdrag?.gataId !== g.id ? <button key={id} className="btn liten" onClick={() => st.vinterRoj(id, g.id)}>{st.resurs(id)?.anrop}</button> : null; })}</td>}
        </tr>))}
    </tbody></table></div>
  );
}

export function MolosVy({ st }: { st: Store }) {
  const v = st.s.vinter; const mol = v.begaran.find((b) => b.typ === "molos");
  const [valt, setValt] = useState<string | undefined>();
  const msg = (id: string) => st.s.net.meddelanden.find((m) => m.id === id);
  return (
    <div className="tvakol">
      <div>
        <Panel titel="MOLOS – Mobilt lednings- och sambandsstöd">
          <p className="gultext liten">Övningsexempel: det finns ingen verifierad teknisk integration mellan MOLOS, Mölndal Energi och kommunens system. Grupper, fordon, modem och takter nedan är antaganden.</p>
          <p>Avrop: <b>{mol ? mol.status : "inte avropad"}</b>{mol?.paPlats != null && " – på plats " + st.vm.tidText(mol.paPlats)}</p>
          <button className="btn" disabled={!!mol && mol.status !== "avslutad"} onClick={() => st.vinterBegar("molos")}>Mölndal Energi avropar MOLOS via Svenska kraftnät</button>
          <div className="tabellram"><table className="tabell kompakt"><thead><tr><th>Grupp</th><th>Status</th><th>Uppdrag</th><th>Sambandsnod</th><th>Röjt</th></tr></thead><tbody>
            {["mol1", "mol2"].map((id) => { const r = st.resurs(id); const f = v.fordon.find((x) => x.resId === id); const n = st.nod(MOLOS_NOD[id]); const rojt = v.ledningsgator.reduce((a, g) => a + (g.rojtAv[id] ?? 0), 0); return (
              <tr key={id}><td><b>{r?.anrop}</b><div className="liten mute">{r?.namn}</div><div className="formagor">{r?.formagor?.map((x) => <span key={x}>{x}</span>)}</div></td><td>{f ? f.status : r?.begaranStatus ?? "ej begärd"}</td><td className="liten">{f?.uppdrag ? f.uppdrag.malText : "–"}</td><td>{n?.kod} {n?.igang ? "igång (repeater)" : "inte aktiv"}</td><td>{rojt.toFixed(1)} km</td></tr>); })}
          </tbody></table></div>
          <p className="liten mute">När gruppen är på plats får den arbetsordrar för röjning av ledningsgator från Mölndal Energi (automatiskt om automatisk fördelning är på, annars med knapparna nedan). Ordrar och lägesrapporter går över FRO-sambandsnätet: MeshCore/LoRa, VHF-packet (Direwolf), VARA FM och VARA HF. Gruppens nod följer dess position och fungerar som repeater.</p>
        </Panel>
        <Panel titel="Ledningsgator – röjning"><GatTabell st={st} valjbar /></Panel>
        <Panel titel="Verifierat från offentliga källor">
          <ul className="enkel">
            <li>MOLOS är Svenska kraftnäts mobila lednings- och sambandsstöd. Enligt FRO stöttar det Svenska kraftnäts röjningspatruller längs kraftledningsgator vid stormar och snöoväder, är utrustat med bandvagnar och terrängfordon och ger trådlöst samband för tal och data. FRO rekryterar och utbildar besättningarna. <a href="https://fro.se/civila_uppdrag/svenska-kraftnat-molos/">fro.se</a></li>
            <li>Operatörer utbildade av FRO bemannar MOLOS. Vid larm kontaktar Svenska kraftnät besättningen. Uppgifter: bygga samband för tal och data, upprätta och driva en ledningsplats, förstärka sambandsplaneringen och fungera som resurs för olika radiosystem. Det mottagande företaget tecknar tillfälliga anställningsavtal med besättningen. <a href="https://www.svk.se/sakerhet-och-beredskap/elberedskap/reparationsberedskap/utbildning-for-frivilligresurser/">svk.se</a></li>
          </ul>
          <h3 className="underrubrik">Antaganden i simulatorn</h3>
          <ul className="enkel liten">
            <li>Två grupper (bandvagnar respektive terrängfordon), röjningstakt 1,4 och 1,1 km skadad ledningsgata per timme (lägre i kraftigt snöfall och underkylt regn). Mölndal Energis egna lag röjer 0,8 km/h.</li>
            <li>Ledningsgatorna L1–L4 och skadornas omfattning är påhittade.</li>
            <li><b>Öppen fråga:</b> hur digitalt datautbyte mellan MOLOS, elnätsföretaget och kommunens system ska gå till. Inget publicerat gränssnitt eller API har hittats, och inget sådant är påhittat här.</li>
          </ul>
        </Panel>
      </div>
      <div>
        <Panel titel={"Lägesrapporter från MOLOS till ledningen (" + v.molosRapporter.length + ")"}>
          {v.molosRapporter.length === 0 && <p className="mute">Inga rapporter ännu.</p>}
          <ul className="enkel liten">{v.molosRapporter.slice(0, 25).map((r, i) => { const m = msg(r.msgId); return <li key={i}><span className="mono">{st.vm.tidText(r.min)}</span> {r.text} <Chip s={m?.status ?? "köad"} /></li>; })}</ul>
          <p className="liten mute">Rapporterna skickas som meddelanden från gruppens nod till staben (KH) över sambandsnätet. Statusen visar om de har kommit fram.</p>
        </Panel>
        <Panel titel="Meddelanden via MOLOS-noderna"><MeddelandeLista st={st} valt={valt} valj={setValt} filter={(m) => ["MOLOS", "MOLOS2"].includes(m.fran) || ["MOLOS", "MOLOS2"].includes(m.till) || m.ref === "AVR-MOLOS" || (m.levVag ?? []).some((x) => x === "MOLOS" || x === "MOLOS2")} /></Panel>
      </div>
    </div>
  );
}
