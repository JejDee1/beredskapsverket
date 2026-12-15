// Fliken Sambandsnät: kartan, fel, sändning, rutttabeller och manuell routing.
import React, { useState } from "react";
import { BEARERS, BEARER_LIST, BearerId, MODEMTYPER, NODTYP_NAMN, modemBarare } from "../model";
import { NetMsg, POLICY_NAMN, PRESET_NAMN, Policy, Preset, lankarMellan, valjLank, effektivPolicy, sandtid, snabbasteVag } from "../net";
import { Store, KL } from "../store";
import { Karta, Legend } from "./karta";
import { Chip, Panel, klocka, sek } from "./util";
import { avkoda } from "../codec";

export function VagValjare({ st, fran, till, vag, satt }: { st: Store; fran: string; till: string; vag: string[]; satt: (v: string[]) => void }) {
  const noder = st.s.net.noder;
  const kedja = [fran, ...vag, till];
  const kod = (id: string) => st.nod(id)?.kod ?? id;
  const varningar: string[] = [];
  for (let i = 0; i < kedja.length - 1; i++) {
    const a = st.nod(kedja[i]), b = st.nod(kedja[i + 1]);
    if (!a || !b) continue;
    if (!lankarMellan(st.s.net, a, b).length) varningar.push("Ingen länk " + a.kod + "–" + b.kod + " just nu");
  }
  for (const h of vag) { const n = st.nod(h); if (n && !n.repeterar) varningar.push(n.kod + " är klient och vidarebefordrar inte"); }
  return (
    <div className="vagval">
      <div className="kedja">
        <b>{kod(fran)}</b>
        {vag.map((h, i) => <span key={i} className="hopchip">→ {kod(h)} <button className="x" aria-label="Ta bort hopp" onClick={() => satt(vag.filter((_, j) => j !== i))}>×</button></span>)}
        <span>→ <b>{kod(till)}</b></span>
      </div>
      <div className="rad">
        <select value="" onChange={(e) => e.target.value && satt([...vag, e.target.value])} aria-label="Lägg till hopp">
          <option value="">+ lägg till hopp…</option>
          {noder.filter((n) => n.id !== fran && n.id !== till && !vag.includes(n.id)).map((n) => <option key={n.id} value={n.id}>{n.kod} – {n.namn}{n.repeterar ? "" : " (klient)"}</option>)}
        </select>
        {vag.length > 0 && <button className="btn liten" onClick={() => satt([])}>Rensa väg</button>}
      </div>
      {varningar.map((v) => <div key={v} className="varning">⚠ {v}</div>)}
    </div>
  );
}

function FelPanel({ st }: { st: Store }) {
  const f = st.s.net.fel;
  return (
    <Panel titel="Störningar och fel">
      <div className="toggles">
        <label className={"toggle " + (f.internetNere ? "pa" : "")}><input type="checkbox" checked={f.internetNere} onChange={(e) => st.fel("internetNere", e.target.checked)} /> Internet nere</label>
        <label className={"toggle " + (f.mobilNere ? "pa" : "")}><input type="checkbox" checked={f.mobilNere} onChange={(e) => st.fel("mobilNere", e.target.checked)} /> Mobilnät nere</label>
      </div>
      <div className="storning">
        <div className="mute liten">Störning/jamming per band</div>
        {BEARER_LIST.filter((b) => b !== "IP").map((b) => (
          <label key={b} className="slider"><span><i className="lgl" style={{ background: BEARERS[b].farg }} />{BEARERS[b].kort}</span>
            <input type="range" min={0} max={100} step={5} value={Math.round(f.storning[b] * 100)} onChange={(e) => st.storning(b, Number(e.target.value) / 100)} onMouseUp={() => st.storningLogg(b)} onTouchEnd={() => st.storningLogg(b)} onKeyUp={() => st.storningLogg(b)} aria-label={"Störning " + BEARERS[b].namn} />
            <b>{Math.round(f.storning[b] * 100)} %</b></label>
        ))}
      </div>
      <p className="mute liten">Klicka på en nod på kartan för att slå ut den, spärra den eller spärra en länk.</p>
    </Panel>
  );
}

function SandPanel({ st, standardFran }: { st: Store; standardFran: string }) {
  const noder = st.s.net.noder;
  const [fran, setFran] = useState(standardFran);
  const [till, setTill] = useState(noder.find((n) => n.id !== standardFran && n.typ === "trygghetspunkt")?.id ?? "TP3");
  const [typ, setTyp] = useState<"TX" | "LR">("TX");
  const [text, setText] = useState("Rapportera läget. Kvittera.");
  const [preset, setPreset] = useState<Preset>("auto");
  const [maxHopp, setMaxHopp] = useState(st.s.net.inst.maxHopp);
  const [manuell, setManuell] = useState(false);
  const [vag, setVag] = useState<string[]>([]);
  const fv = snabbasteVag(st.s.net, fran, till, preset);
  return (
    <Panel titel="Skicka meddelande">
      <div className="formgrid">
        <label>Från<select value={fran} onChange={(e) => { setFran(e.target.value); setVag([]); }}>{noder.map((n) => <option key={n.id} value={n.id}>{n.kod} – {n.namn}</option>)}</select></label>
        <label>Till<select value={till} onChange={(e) => { setTill(e.target.value); setVag([]); }}>{noder.filter((n) => n.id !== fran).map((n) => <option key={n.id} value={n.id}>{n.kod} – {n.namn}</option>)}</select></label>
        <label>Typ<select value={typ} onChange={(e) => setTyp(e.target.value as "TX" | "LR")}><option value="TX">Fritext (TX)</option><option value="LR">Lägesrapport (LR)</option></select></label>
        <label>Bärare<select value={preset} onChange={(e) => setPreset(e.target.value as Preset)}>{(Object.keys(PRESET_NAMN) as Preset[]).map((p) => <option key={p} value={p}>{PRESET_NAMN[p]}</option>)}</select></label>
        <label>Max hopp<input type="number" min={1} max={16} value={maxHopp} onChange={(e) => setMaxHopp(Math.max(1, Math.min(16, Number(e.target.value) || 1)))} /></label>
        <label className="check"><input type="checkbox" checked={manuell} onChange={(e) => setManuell(e.target.checked)} /> Manuell väg</label>
      </div>
      <label className="block">Text<textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} /></label>
      {manuell && <VagValjare st={st} fran={fran} till={till} vag={vag} satt={setVag} />}
      <div className="rad mellan">
        <span className="mute liten">{fv ? "Snabbaste möjliga väg nu: " + st.net.vagText(fv.vag) + " (≈ " + sek(fv.ms) + ")" : "⚠ Ingen möjlig väg just nu med valda bärare"}</span>
        <button className="btn prim" onClick={() => st.skickaMeddelande({ typ, fran, till, text, preset, maxHopp, manuellVag: manuell ? vag : undefined })}>Skicka</button>
      </div>
    </Panel>
  );
}

function NodPanel({ st, id, stang }: { st: Store; id: string; stang: () => void }) {
  const n = st.nod(id);
  const [mal, setMal] = useState("");
  const [vag, setVag] = useState<string[]>([]);
  if (!n) return null;
  const s = st.s.net;
  const grannar = s.noder.filter((o) => o.id !== n.id).map((o) => ({ o, ls: lankarMellan(s, n, o) })).filter((x) => x.ls.length || s.fel.sparradeLankar.includes([n.id, x.o.id].sort().join("|")));
  const rutter = Object.entries(s.rutter[n.id] ?? {});
  const sparrad = s.fel.sparradeNoder.includes(n.id);
  return (
    <Panel titel={n.kod + " – " + n.namn} extra={<button className="btn liten" onClick={stang}>Stäng</button>} className="nodpanel">
      <div className="mute liten">{NODTYP_NAMN[n.typ]} · {n.repeterar ? "Repeater (vidarebefordrar)" : "Klient (vidarebefordrar inte)"} · {n.igang ? "igång" : "UTSLAGEN"}{sparrad ? " · spärrad för routing" : ""}</div>
      <div className="rad wrap">
        <button className={"btn " + (n.igang ? "fara" : "ok")} onClick={() => st.vaxlaNod(n.id)}>{n.igang ? "Slå ut nod" : "Starta nod"}</button>
        <button className="btn" onClick={() => st.sparrNod(n.id)}>{sparrad ? "Häv spärr" : "Spärra för routing"}</button>
        <button className="btn" onClick={() => st.vaxlaRepeater(n.id)}>{n.repeterar ? "Gör till klient" : "Gör till repeater"}</button>
        <button className="btn" onClick={() => st.net.advert(n.id)}>Skicka advert</button>
      </div>
      <h3>Modem</h3>
      <div className="modemrad">{n.modem.map((m) => <span key={m.id} className={"mchip" + (m.aktiv ? "" : " av")} style={{ borderColor: BEARERS[modemBarare(m)].farg }}>{MODEMTYPER[m.typ].kort} · {BEARERS[modemBarare(m)].kort}{m.typ === "ip" ? " (" + (m.ipNat === "mobil" ? "mobil" : "fast") + ")" : ""}</span>)}</div>
      <h3>Grannar och länkar</h3>
      <table className="tabell kompakt"><thead><tr><th>Granne</th><th>Bärare (kvalitet)</th><th></th></tr></thead><tbody>
        {grannar.length === 0 && <tr><td colSpan={3} className="mute">Inga fungerande länkar.</td></tr>}
        {grannar.map(({ o, ls }) => <tr key={o.id}><td>{o.kod}</td><td>{ls.length ? ls.map((l) => <span key={l.barare} className="bchip" style={{ borderColor: BEARERS[l.barare].farg }}>{BEARERS[l.barare].kort} {Math.round(l.kval * 100)}%</span>) : <span className="rodtext">spärrad</span>}</td><td><button className="btn liten" onClick={() => st.sparrLank(n.id, o.id)}>{s.fel.sparradeLankar.includes([n.id, o.id].sort().join("|")) ? "Häv" : "Spärra"}</button></td></tr>)}
      </tbody></table>
      <h3>Rutttabell (inlärda vägar)</h3>
      <table className="tabell kompakt"><thead><tr><th>Mål</th><th>Väg</th><th>Källa</th><th></th></tr></thead><tbody>
        {rutter.length === 0 && <tr><td colSpan={4} className="mute">Tom. Vägar lärs in när meddelanden eller adverts går som flood.</td></tr>}
        {rutter.map(([m, r]) => <tr key={m}><td>{st.nod(m)?.kod}</td><td>{st.net.vagText(r.vag)}</td><td>{r.last ? "🔒 manuell" : r.kalla}</td><td><button className="btn liten" onClick={() => st.rensaRutt(n.id, m)}>Rensa</button></td></tr>)}
      </tbody></table>
      <div className="rad"><button className="btn liten" onClick={() => st.rensaRutt(n.id)}>Rensa hela tabellen</button></div>
      <h3>Lås en manuell väg</h3>
      <select value={mal} onChange={(e) => { setMal(e.target.value); setVag([]); }} aria-label="Mål för låst väg"><option value="">Välj mål…</option>{s.noder.filter((o) => o.id !== n.id).map((o) => <option key={o.id} value={o.id}>{o.kod} – {o.namn}</option>)}</select>
      {mal && <><VagValjare st={st} fran={n.id} till={mal} vag={vag} satt={setVag} /><button className="btn prim" onClick={() => { st.lasVag(n.id, mal, vag); setMal(""); setVag([]); }}>Lås väg</button></>}
    </Panel>
  );
}

function PolicyPanel({ st }: { st: Store }) {
  const i = st.s.net.inst;
  return (
    <Panel titel="Routinginställningar">
      <table className="tabell kompakt"><thead><tr><th>Bärare</th><th>Policy</th></tr></thead><tbody>
        {BEARER_LIST.map((b) => <tr key={b}><td><i className="lgl" style={{ background: BEARERS[b].farg }} />{BEARERS[b].namn}</td><td><select value={i.bararPolicy[b]} onChange={(e) => st.policy(b, e.target.value as Policy)}>{(Object.keys(POLICY_NAMN) as Policy[]).map((p) => <option key={p} value={p}>{POLICY_NAMN[p]}</option>)}</select></td></tr>)}
      </tbody></table>
      <div className="formgrid">
        <label>Max hopp (flood)<input type="number" min={1} max={16} value={i.maxHopp} onChange={(e) => st.inst("maxHopp", Math.max(1, Math.min(16, Number(e.target.value) || 1)))} /></label>
        <label>Försök längs väg<input type="number" min={1} max={8} value={i.directForsok} onChange={(e) => st.inst("directForsok", Math.max(1, Math.min(8, Number(e.target.value) || 1)))} /></label>
        <label>Försök som flood<input type="number" min={1} max={8} value={i.floodForsok} onChange={(e) => st.inst("floodForsok", Math.max(1, Math.min(8, Number(e.target.value) || 1)))} /></label>
        <label className="check"><input type="checkbox" checked={i.lastFallback} onChange={(e) => st.inst("lastFallback", e.target.checked)} /> Flood som reserv om låst väg fallerar</label>
      </div>
      <div className="rad"><button className="btn" onClick={() => st.advertAlla()}>Advert från alla noder</button></div>
    </Panel>
  );
}

export function MeddelandeLista({ st, valt, valj, filter }: { st: Store; valt?: string; valj: (id?: string) => void; filter?: (m: NetMsg) => boolean }) {
  const ms = st.s.net.meddelanden.filter(filter ?? (() => true)).slice(0, 40);
  const kod = (id: string) => st.nod(id)?.kod ?? id;
  return (
    <div className="msglista">
      {ms.length === 0 && <p className="mute">Inga meddelanden ännu.</p>}
      {ms.map((m) => {
        const sista = m.forsok[m.forsok.length - 1];
        return (
          <div key={m.id} className={"msg " + (valt === m.id ? "vald" : "")}>
            <button className="msghuvud" onClick={() => valj(valt === m.id ? undefined : m.id)}>
              <span className="mono">{klocka(st.s.startTid + m.skapad)}</span>
              <b>{m.ref}</b>
              <span>{kod(m.fran)} → {kod(m.till)}</span>
              <span className="mute">{sista ? sista.lage + " #" + sista.nr : ""}</span>
              <Chip s={m.status} />
            </button>
            {valt === m.id && <Sparning st={st} m={m} />}
          </div>
        );
      })}
    </div>
  );
}

function Sparning({ st, m }: { st: Store; m: NetMsg }) {
  const kod = (id: string) => st.nod(id)?.kod ?? id;
  const a = avkoda(m.kodad);
  const okHopp = m.hopp.filter((h) => h.ok && (h.kind === "DATA" || h.kind === "ACK" || h.kind === "PATH"));
  const vagHopp = m.levVag ? [m.fran, ...m.levVag, m.till] : null;
  const pa = vagHopp ? vagHopp.slice(0, -1).map((x, i) => okHopp.find((h) => h.kind === "DATA" && h.fran === x && h.till === vagHopp[i + 1])) : [];
  return (
    <div className="sparning">
      <div className="mono kodad">{m.kodad}</div>
      <div className="mute liten">{m.bytes} byte · CRC {a?.crcOk ? "OK" : "fel"} · bärarval: {PRESET_NAMN[m.preset]} · max {m.maxHopp} hopp{m.manuellVag ? " · manuell väg " + st.net.vagText(m.manuellVag) : ""}{m.dubbletter ? " · " + m.dubbletter + " dubbletter kastade" : ""}</div>
      {m.anmarkning && <div className="varning">{m.anmarkning}</div>}
      <h4>Försök</h4>
      <ol className="forsok">{m.forsok.map((f) => <li key={f.nr}>{f.lage}{f.vag ? " via " + st.net.vagText(f.vag) : ""} · start {sek(f.start - m.skapad)} · <Chip s={f.utfall === "ack" ? "kvitterad" : f.utfall === "timeout" ? "misslyckad" : "sänds"}>{f.utfall === "ack" ? "kvittens" : f.utfall === "timeout" ? "ingen kvittens" : "väntar"}</Chip></li>)}</ol>
      {vagHopp && <>
        <h4>Levererad väg (hopp för hopp)</h4>
        <table className="tabell kompakt"><thead><tr><th>Hopp</th><th>Bärare</th><th>Modem</th><th>Sändtid</th><th>Klart efter</th></tr></thead><tbody>
          {pa.map((h, i) => <tr key={i}><td>{kod(vagHopp[i])} → {kod(vagHopp[i + 1])}</td><td>{h ? <span className="bchip" style={{ borderColor: BEARERS[h.barare].farg }}>{BEARERS[h.barare].kort}</span> : "?"}</td><td>{h ? MODEMTYPER[h.modem as keyof typeof MODEMTYPER]?.kort : ""}</td><td>{h ? sek(h.slut - h.start) : ""}</td><td>{h ? sek(h.slut - m.skapad) : ""}</td></tr>)}
        </tbody></table>
      </>}
      <div className="mute liten">Levererad: {m.levererad != null ? sek(m.levererad - m.skapad) : "–"} · Kvittens hos avsändaren: {m.kvitterad != null ? sek(m.kvitterad - m.skapad) : "–"} · Sändningar totalt: {m.hopp.length} ({m.hopp.filter((h) => !h.ok).length} tappade)</div>
    </div>
  );
}

export function SambandsVy({ st, standardFran = KL }: { st: Store; standardFran?: string }) {
  const [vald, setVald] = useState<string | undefined>();
  const [valtMsg, setValtMsg] = useState<string | undefined>();
  const m = st.s.net.meddelanden.find((x) => x.id === valtMsg);
  const mark = m ? { fran: m.fran, till: m.till, vag: m.levVag ?? m.forsok[m.forsok.length - 1]?.vag ?? [] } : undefined;
  return (
    <div className="natlayout">
      <div className="kartkol">
        <div className="kartram"><Karta st={st} lage="nat" vald={vald} valj={setVald} markVag={mark} /></div>
        <Legend lage="nat" />
        <Panel titel="Meddelanden och leveransstatus"><MeddelandeLista st={st} valt={valtMsg} valj={setValtMsg} /></Panel>
      </div>
      <div className="sidokol">
        {vald && <NodPanel key={vald} st={st} id={vald} stang={() => setVald(undefined)} />}
        <SandPanel st={st} standardFran={standardFran} />
        <FelPanel st={st} />
        <PolicyPanel st={st} />
      </div>
    </div>
  );
}

// Används i hjälpvyn för att visa att bärarvalet följer policyn.
export function bararForklaring(st: Store, a: string, b: string, bytes = 120) {
  const na = st.nod(a), nb = st.nod(b); if (!na || !nb) return "";
  const l = valjLank(lankarMellan(st.s.net, na, nb), effektivPolicy(st.s.net, "auto"), bytes);
  return l ? BEARERS[l.barare].namn + " ≈ " + sek(sandtid(bytes, l.barare, l.bps)) : "ingen länk";
}
export type { BearerId };
