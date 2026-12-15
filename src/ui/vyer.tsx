// Verksamhetsvyer: lägesbild, arbetsordrar, resurser, trygghetspunkter och rollvyer.
import React, { useState } from "react";
import { AO_FLODE, AOStatus, Arbetsorder, Prio, ResursKategori, ResursStatus, Trygghetspunkt } from "../model";
import { PRESET_NAMN, Preset } from "../net";
import { Store, KL } from "../store";
import { Karta, Legend } from "./karta";
import { Chip, Panel, datumKlocka, klocka } from "./util";
import { MeddelandeLista, VagValjare } from "./natverk";
import { vinterLarm, grupp } from "./vinter";
import { FORMAGOR, Formaga } from "../model";

export function larm(st: Store) {
  const ut: { niva: "rod" | "gul"; text: string }[] = [];
  for (const r of st.s.resurser) if (r.kategori === "reservkraft" && r.status === "insatt" && (r.brandstimmar ?? 99) < 16) ut.push({ niva: (r.brandstimmar ?? 0) < 12 ? "rod" : "gul", text: "Reservkraft: " + r.namn + " vid " + r.plats + " har bränsle för " + r.brandstimmar + " h" });
  for (const r of st.s.resurser) if (r.status === "ur funktion") ut.push({ niva: "gul", text: r.namn + " (" + r.plats + ") är ur funktion" });
  for (const t of st.s.tp) if (t.oppen === "öppen" && t.besokare / t.kapacitet > 0.8) ut.push({ niva: "gul", text: "TP " + t.namn + " nära full: " + t.besokare + "/" + t.kapacitet });
  for (const t of st.s.tp) if (t.oppen === "öppen" && !t.reservkraft) ut.push({ niva: "rod", text: (t.typ === "värmestuga" ? "" : "TP ") + t.namn + " är öppen utan reservkraft" });
  for (const t of st.s.tp) if (t.oppen === "förberedd" && !t.reservkraft) ut.push({ niva: "gul", text: "TP " + t.namn + " saknar fast reservkraft" });
  for (const n of st.s.net.noder) if (!n.igang && n.id !== "MOLOS") ut.push({ niva: "rod", text: "Sambandsnod " + n.kod + " (" + n.namn + ") är utslagen" });
  if (st.s.net.fel.internetNere) ut.push({ niva: "gul", text: "Fast internet nere – trafik går över radio" });
  if (st.s.net.fel.mobilNere) ut.push({ niva: "gul", text: "Mobilnätet nere" });
  const p1 = st.s.ordrar.filter((a) => a.prio === 1 && a.status !== "klar");
  if (p1.length) ut.push({ niva: "gul", text: p1.length + " prio 1-ordrar är inte klara" });
  for (const m of st.s.net.meddelanden.slice(0, 20)) if (m.status === "misslyckad") ut.push({ niva: "rod", text: "Meddelande " + m.ref + " till " + (st.nod(m.till)?.kod ?? m.till) + " kom inte fram" });
  ut.push(...vinterLarm(st));
  return ut;
}

export function LageVy({ st }: { st: Store }) {
  const tp = st.s.tp; const r = st.s.resurser;
  const oppna = tp.filter((t) => t.oppen === "öppen");
  const besok = oppna.reduce((s, t) => s + t.besokare, 0);
  const ev = r.filter((x) => x.kategori === "reservkraft" && x.status === "insatt");
  const minEv = ev.length ? Math.min(...ev.map((x) => x.brandstimmar ?? 0)) : 0;
  const aktivaAO = st.s.ordrar.filter((a) => a.status !== "klar").length;
  const L = larm(st);
  return (
    <div className="natlayout">
      <div className="kartkol">
        <div className="kartram"><Karta st={st} lage="lage" /></div>
        <Legend lage="lage" />
      </div>
      <div className="sidokol">
        <div className="nyckeltal">
          <div><b>{oppna.length}/{tp.length}</b><span>trygghetspunkter öppna</span></div>
          <div><b>{besok}</b><span>besökare just nu</span></div>
          <div className={ev.length && minEv < 12 ? "rodkant" : ""}><b>{ev.length ? minEv + " h" : "–"}</b><span>kortast bränsletid (elverk i drift)</span></div>
          <div><b>{aktivaAO}</b><span>aktiva arbetsordrar</span></div>
        </div>
        <Panel titel={"Larm och bevakning (" + L.length + ")"}>
          {L.length === 0 && <p className="mute">Inga larm.</p>}
          <ul className="larm">{L.map((l, i) => <li key={i} className={l.niva}>{l.text}</li>)}</ul>
          <p className="mute liten">Larmregler: bränsle under 12/16 h, TP över 80 % beläggning eller öppen utan reservkraft, utslagna noder, öppna prio 1-ordrar, meddelanden som inte kom fram samt vinterreglerna (snödjup, snöintensitet, underkylt regn, väntetid, lager, passgräns, strömavbrott).</p>
        </Panel>
        <Panel titel="Scenario">
          <p><b>Övning Vinter 27 – Mölndals stad.</b> Ett snöoväder drar in över Mölndal en januarimorgon. Staben sitter i stadshuset (Göteborgsvägen 11–17), driftledningen för vinterväghållning på Stadsservice depå (Skedebrogatan 1). Snöovädret ger strömavbrott i Mölndal Energis nät i Lindome och Hällesåker, värmestugor öppnas, Hemvärnet och MOLOS begärs och resurser lånas mellan Mölndal, Härryda, Göteborg och Kungsbacka. FRO bemannar sambandet.</p>
          <p>Styr övningen under <b>Vinterövning</b>; följ snöröjningen under <b>Vinter</b>, elnätet under <b>Energi</b> och grannkommunerna under <b>Samverkan</b>.</p>
          <p className="gultext liten">ÖVNING – platser och fordon är exempel, inte Mölndals stads verkliga planering. Trygghetspunkternas adresser kommer från molndal.se; sambandsplatser, fordon, anrop, elnät, siffror och händelser är påhittade.</p>
        </Panel>
      </div>
    </div>
  );
}

function aoRef(a: Arbetsorder) { return "AO-" + String(a.nr).padStart(4, "0"); }

function Stegare({ a }: { a: Arbetsorder }) {
  const idx = AO_FLODE.indexOf(a.status);
  return (
    <ol className="stegare">
      {AO_FLODE.map((s, i) => { const h = [...a.historik].reverse().find((x) => x.status === s); return <li key={s} className={i <= idx ? "klar" : ""}><span className="punkt" /><b>{s}</b><small>{h ? klocka(h.tid) + (h.via ? " · " + h.via : "") : ""}</small></li>; })}
    </ol>
  );
}

function SkickaKnapp({ st, a }: { st: Store; a: Arbetsorder }) {
  const [preset, setPreset] = useState<Preset>("auto");
  const [man, setMan] = useState(false);
  const [vag, setVag] = useState<string[]>([]);
  const enh = st.resurs(a.enhetId);
  return (
    <div className="skickarad">
      <select value={preset} onChange={(e) => setPreset(e.target.value as Preset)} aria-label="Bärare">{(Object.keys(PRESET_NAMN) as Preset[]).map((p) => <option key={p} value={p}>{PRESET_NAMN[p]}</option>)}</select>
      <label className="check"><input type="checkbox" checked={man} onChange={(e) => setMan(e.target.checked)} /> Manuell väg</label>
      <button className="btn prim" onClick={() => st.skickaAO(a.id, { preset, manuellVag: man ? vag : undefined })}>{a.status === "skapad" ? "Skicka" : "Skicka igen"}</button>
      {man && enh?.nodId && <VagValjare st={st} fran={KL} till={enh.nodId} vag={vag} satt={setVag} />}
    </div>
  );
}

export function OrderVy({ st }: { st: Store }) {
  const enheter = st.s.resurser.filter((r) => r.arEnhet);
  const [f, setF] = useState({ rubrik: "", beskrivning: "", prio: 2 as Prio, enhetId: enheter[0]?.id ?? "", plats: "" });
  const [valtMsg, setValtMsg] = useState<string | undefined>();
  const [filter, setFilter] = useState<"alla" | "aktiva" | "klara">("aktiva");
  const lista = st.s.ordrar.filter((a) => filter === "alla" || (filter === "klara" ? a.status === "klar" : a.status !== "klar"));
  return (
    <div className="tvakol">
      <div>
        <Panel titel="Ny arbetsorder">
          <div className="formgrid">
            <label className="bred">Rubrik<input value={f.rubrik} placeholder="t.ex. Kör diesel till TP Almåshallen" onChange={(e) => setF({ ...f, rubrik: e.target.value })} /></label>
            <label>Enhet<select value={f.enhetId} onChange={(e) => setF({ ...f, enhetId: e.target.value })}>{enheter.map((r) => <option key={r.id} value={r.id}>{r.anrop ?? r.enhet} – {r.namn}</option>)}</select></label>
            <label>Prioritet<select value={f.prio} onChange={(e) => setF({ ...f, prio: Number(e.target.value) as Prio })}><option value={1}>1 – akut</option><option value={2}>2 – hög</option><option value={3}>3 – normal</option></select></label>
            <label className="bred">Plats<input value={f.plats} placeholder="t.ex. Sagbrovägen 30, Lindome" onChange={(e) => setF({ ...f, plats: e.target.value })} /></label>
            <label className="bred">Beskrivning<textarea rows={2} value={f.beskrivning} onChange={(e) => setF({ ...f, beskrivning: e.target.value })} /></label>
          </div>
          <div className="rad mellan"><span className="mute liten">Ordern skickas från krisledningen (KH) till enhetens sambandsnod.</span>
            <button className="btn prim" disabled={!f.rubrik.trim()} onClick={() => { st.skapaAO({ ...f, rubrik: f.rubrik.trim(), plats: f.plats.trim() || "–" }); setF({ ...f, rubrik: "", beskrivning: "", plats: "" }); }}>Skapa arbetsorder</button></div>
        </Panel>
        <Panel titel="Meddelanden för arbetsordrar"><MeddelandeLista st={st} valt={valtMsg} valj={setValtMsg} filter={(m) => m.typ === "AO" || m.typ === "KV"} /></Panel>
      </div>
      <div>
        <div className="flikrad liten">{(["aktiva", "klara", "alla"] as const).map((x) => <button key={x} className={filter === x ? "aktiv" : ""} onClick={() => setFilter(x)}>{x[0].toUpperCase() + x.slice(1)}</button>)}</div>
        {lista.map((a) => {
          const enh = st.resurs(a.enhetId);
          const senaste = a.meddelandeIds[0] ? st.s.net.meddelanden.find((m) => m.id === a.meddelandeIds[0]) : undefined;
          return (
            <article key={a.id} className={"aokort prio" + a.prio}>
              <header><b>{aoRef(a)}</b><span className={"prio p" + a.prio}>P{a.prio}</span><h3>{a.rubrik}</h3><Chip s={a.status} /></header>
              <p className="mute">{a.beskrivning || "–"}</p>
              <div className="liten">Enhet: <b>{enh?.anrop ?? enh?.enhet}</b> ({enh?.namn}) · Plats: {a.plats}</div>
              <Stegare a={a} />
              {senaste && <div className="liten">Senaste meddelande {senaste.ref}: <Chip s={senaste.status} /> {senaste.anmarkning && <span className="rodtext">{senaste.anmarkning}</span>}</div>}
              {(a.status === "skapad" || a.status === "skickad") && <SkickaKnapp st={st} a={a} />}
              <details><summary>Historik ({a.historik.length})</summary><ul className="hist">{a.historik.map((h, i) => <li key={i}>{datumKlocka(h.tid)} · {h.status} · {h.av}{h.via ? " · via " + h.via : ""}</li>)}</ul></details>
            </article>
          );
        })}
      </div>
    </div>
  );
}

const KAT: Record<ResursKategori, string> = { personal: "Personal", fordon: "Fordon", reservkraft: "Reservkraft", vatten: "Vatten", materiel: "Materiel", organisation: "Organisation" };
export function ResursVy({ st }: { st: Store }) {
  const [kat, setKat] = useState<ResursKategori | "alla">("alla");
  const [fm, setFm] = useState<Formaga[]>([]);
  const [ag, setAg] = useState<"alla" | "egen" | "kom" | "ent" | "lan" | "ext">("alla");
  const lista = st.s.resurser.filter((r) => (kat === "alla" || r.kategori === kat) && fm.every((f) => r.formagor?.includes(f)) && (ag === "alla" || grupp(r) === ag));
  return (
    <div>
      <div className="nyckeltal rad5">{(Object.keys(KAT) as ResursKategori[]).map((k) => { const rs = st.s.resurser.filter((r) => r.kategori === k); return <button key={k} className={kat === k ? "vald" : ""} onClick={() => setKat(kat === k ? "alla" : k)}><b>{rs.reduce((s, r) => s + r.antal, 0)}</b><span>{KAT[k]} · {rs.filter((r) => r.status === "tillgänglig").length} tillg.</span></button>; })}</div>
      <div className="formagafilter"><span className="liten">Ägare:</span>{([["alla", "Alla"], ["egen", "Egna fordon, Mölndals stad"], ["kom", "Övrigt kommunalt"], ["ent", "Entreprenör"], ["lan", "Grannkommuner"], ["ext", "Externa (Mölndal Energi, MOLOS, Hemvärnet m.fl.)"]] as const).map(([k, n]) => <button key={k} className={"tagg" + (ag === k ? " vald" : "")} onClick={() => setAg(k)}>{n}</button>)}</div>
      <div className="formagafilter"><span className="liten">Filtrera på förmåga:</span>{FORMAGOR.map((f) => <button key={f} className={"tagg" + (fm.includes(f) ? " vald" : "")} onClick={() => setFm(fm.includes(f) ? fm.filter((x) => x !== f) : [...fm, f])}>{f}</button>)}{fm.length > 0 && <button className="btn liten" onClick={() => setFm([])}>Rensa</button>}</div>
      <Panel titel={"Resursregister" + (kat !== "alla" ? " – " + KAT[kat] : "") + " (" + lista.length + ")"}>
        <div className="tabellram"><table className="tabell">
          <thead><tr><th>Resurs</th><th>Förmågor</th><th>Antal</th><th>Status</th><th>Plats</th><th>Bränsle</th><th>Kommentar</th></tr></thead>
          <tbody>{lista.map((r) => (
            <tr key={r.id}>
              <td><b>{r.namn}</b>{(r.anrop ?? r.enhet) && <span className="enhet">{r.anrop ?? r.enhet}</span>}<div className="liten mute">{KAT[r.kategori]}{r.agare ? " · " + r.agare : r.organisation ? " · " + r.organisation : ""}{r.lanStatus === "inlånad" ? " · INLÅNAD" : r.lanStatus === "utlånad" ? " · UTLÅNAD till " + r.lanTill : ""}{r.kraverBegaran ? " · kräver " + (r.kraverBegaran === "hemvarnet" ? "begäran om stöd" : r.kraverBegaran === "molos" ? "avrop via Svenska kraftnät" : "begäran till grannkommun") + (r.begaranStatus ? " (" + r.begaranStatus + ")" : "") : ""}</div></td><td><div className="formagor">{r.formagor?.map((x) => <span key={x}>{x}</span>)}</div></td><td>{r.antal}</td>
              <td><select className={"st " + r.status.replace(" ", "")} value={r.status} onChange={(e) => st.resursStatus(r.id, e.target.value as ResursStatus)}>{(["tillgänglig", "insatt", "reserv", "ur funktion"] as ResursStatus[]).map((s) => <option key={s}>{s}</option>)}</select></td>
              <td>{r.plats}{r.nodId && <span className="mute"> ({st.nod(r.nodId)?.kod})</span>}</td>
              <td>{r.brandstimmar != null ? <div className="brand"><div className="stapel"><i style={{ width: Math.min(100, (r.brandstimmar / 48) * 100) + "%", background: r.brandstimmar < 12 ? "#FF5D5D" : r.brandstimmar < 16 ? "#F7C922" : "#3FD18A" }} /></div><span>{r.brandstimmar} h</span><button className="btn liten" onClick={() => st.tanka(r.id)}>Tanka</button></div> : "–"}</td>
              <td className="mute">{r.kommentar ?? ""}</td>
            </tr>))}</tbody>
        </table></div>
      </Panel>
    </div>
  );
}

function TPKort({ st, t }: { st: Store; t: Trygghetspunkt }) {
  const pct = Math.round((t.besokare / t.kapacitet) * 100);
  return (
    <article className={"tpkort " + t.oppen}>
      <header><h3>{t.namn}</h3><Chip s={t.oppen === "öppen" ? "kvitterad" : t.oppen === "förberedd" ? "sänds" : "köad"}>{t.oppen}</Chip></header>
      <div className="tprad"><span>Besökare</span><div className="stapel"><i style={{ width: Math.min(100, pct) + "%", background: pct > 80 ? "#F7C922" : "#5FB0EA" }} /></div><b>{t.besokare}/{t.kapacitet}</b></div>
      <div className="tprad"><span>Reservkraft</span><b className={t.reservkraft ? "" : "rodtext"}>{t.reservkraft ? "Ja, " + t.brandstimmar + " h bränsle" : "Nej"}</b></div>
      {t.adress && <div className="tprad"><span>Adress</span><b>{t.adress}</b></div>}
      <div className="tprad"><span>Behov</span><div className="behov">{t.behov.length ? t.behov.map((b) => <span key={b}>{b}</span>) : <i className="mute">inga</i>}</div></div>
      <div className="mute liten">{t.typ === "värmestuga" ? "Värmestuga" : "Trygghetspunkt"} · Sambandsnod: {st.nod(t.nodId)?.kod} · Senaste rapport: {t.senastRapport ? klocka(t.senastRapport) : "vid scenariostart"}{t.kalla ? " · Källa: " + t.kalla : ""}</div>
      {st.s.roll === "stab" && <div className="rad">{(["öppen", "förberedd", "stängd"] as const).filter((x) => x !== t.oppen).map((x) => <button key={x} className="btn liten" onClick={() => st.vinterTP(t.id, x)}>{x === "öppen" ? "Öppna" : x === "förberedd" ? "Förbered" : "Stäng"}</button>)}</div>}
    </article>
  );
}

export function TPVy({ st }: { st: Store }) {
  return (<div><p className="mute">Trygghetspunkterna uppdateras när deras lägesrapporter kommer fram till krisledningen över sambandsnätet. Byt till rollen <b>Trygghetspunkt</b> för att rapportera.</p><div className="tpgrid">{st.s.tp.map((t) => <TPKort key={t.id} st={st} t={t} />)}</div></div>);
}

export function TPRollVy({ st }: { st: Store }) {
  const t = st.s.tp.find((x) => x.id === st.s.rollTp) ?? st.s.tp[0];
  const [f, setF] = useState({ oppen: t.oppen, besokare: t.besokare, reservkraft: t.reservkraft, brandstimmar: t.brandstimmar, behov: t.behov.join(", ") });
  const [senast, setSenast] = useState(t.id);
  if (senast !== t.id) { setSenast(t.id); setF({ oppen: t.oppen, besokare: t.besokare, reservkraft: t.reservkraft, brandstimmar: t.brandstimmar, behov: t.behov.join(", ") }); }
  return (
    <div className="tvakol">
      <div>
        <Panel titel={"Min trygghetspunkt: " + t.namn}>
          <div className="formgrid">
            <label>Status<select value={f.oppen} onChange={(e) => setF({ ...f, oppen: e.target.value as Trygghetspunkt["oppen"] })}><option>öppen</option><option>förberedd</option><option>stängd</option></select></label>
            <label>Besökare (av {t.kapacitet})<input type="number" min={0} value={f.besokare} onChange={(e) => setF({ ...f, besokare: Math.max(0, Number(e.target.value) || 0) })} /></label>
            <label className="check"><input type="checkbox" checked={f.reservkraft} onChange={(e) => setF({ ...f, reservkraft: e.target.checked })} /> Reservkraft i drift</label>
            <label>Bränsle (timmar)<input type="number" min={0} value={f.brandstimmar} onChange={(e) => setF({ ...f, brandstimmar: Math.max(0, Number(e.target.value) || 0) })} /></label>
            <label className="bred">Behov (kommaseparerade)<input value={f.behov} onChange={(e) => setF({ ...f, behov: e.target.value })} /></label>
          </div>
          <div className="rad mellan"><span className="mute liten">Rapporten skickas som LR från {st.nod(t.nodId)?.kod} till krisledningen.</span>
            <button className="btn prim" onClick={() => st.tpRapport(t.id, { oppen: f.oppen, besokare: f.besokare, reservkraft: f.reservkraft, brandstimmar: f.brandstimmar, behov: f.behov.split(",").map((x) => x.trim()).filter(Boolean) })}>Skicka lägesrapport</button></div>
        </Panel>
        <Panel titel="Mina meddelanden"><MeddelandeLista st={st} valj={() => {}} filter={(m) => m.fran === t.nodId || m.till === t.nodId} /></Panel>
      </div>
      <div><h3 className="underrubrik">Så ser staben min punkt just nu</h3><TPKort st={st} t={t} /></div>
    </div>
  );
}

export function FaltVy({ st }: { st: Store }) {
  const enh = st.resurs(st.s.rollEnhet);
  const [valt, setValt] = useState<string | undefined>();
  const [text, setText] = useState("");
  if (!enh) return null;
  const ordrar = st.s.ordrar.filter((a) => a.enhetId === enh.id && a.status !== "skapad");
  const nasta = (s: AOStatus): AOStatus | null => s === "skickad" || s === "mottagen" ? "påbörjad" : s === "påbörjad" ? "klar" : null;
  return (
    <div className="tvakol">
      <div>
        <h3 className="underrubrik">Arbetsordrar till {enh.anrop ?? enh.enhet} – {enh.namn}</h3>
        {ordrar.length === 0 && <p className="mute">Inga ordrar har skickats till enheten ännu.</p>}
        {ordrar.map((a) => {
          const n = nasta(a.status);
          const vantar = a.meddelandeIds.map((id) => st.s.net.meddelanden.find((m) => m.id === id)).find((m) => m && m.typ === "KV" && (m.status === "sänds" || m.status === "köad"));
          const mottagen = a.historik.some((h) => h.status === "mottagen");
          return (
            <article key={a.id} className={"aokort prio" + a.prio}>
              <header><b>{aoRef(a)}</b><span className={"prio p" + a.prio}>P{a.prio}</span><h3>{a.rubrik}</h3><Chip s={a.status} /></header>
              <p>{a.beskrivning}</p><div className="liten">Plats: {a.plats}</div>
              {!mottagen && a.status === "skickad" ? <p className="mute liten">Ordern är på väg över sambandsnätet…</p> : <Stegare a={a} />}
              {n && mottagen && <div className="rad"><button className="btn prim" disabled={!!vantar} onClick={() => st.faltStatus(a.id, n)}>{n === "påbörjad" ? "Påbörja" : "Rapportera klar"}</button>{vantar && <span className="mute liten">Statusrapport på väg ({vantar.ref}: {vantar.status})…</span>}</div>}
            </article>
          );
        })}
      </div>
      <div>
        <Panel titel="Snabbrapport till krisledningen">
          <textarea rows={3} value={text} placeholder="t.ex. Träd över vägen mot Hällesåker." onChange={(e) => setText(e.target.value)} />
          <div className="rad"><button className="btn prim" disabled={!text.trim() || !enh.nodId} onClick={() => { st.skickaMeddelande({ typ: "LR", fran: enh.nodId!, till: KL, text: text.trim() }); setText(""); }}>Skicka</button></div>
        </Panel>
        <Panel titel="Enhetens meddelanden"><MeddelandeLista st={st} valt={valt} valj={setValt} filter={(m) => m.fran === enh.nodId || m.till === enh.nodId} /></Panel>
      </div>
    </div>
  );
}
