import React, { useEffect, useState } from "react";
import { ROLL_NAMN, Roll } from "./model";
import { useStore, VERSION, store } from "./store";
import { datumKlocka } from "./ui/util";
import { LageVy, OrderVy, ResursVy, TPVy, TPRollVy, FaltVy, larm } from "./ui/vyer";
import { SambandsVy } from "./ui/natverk";
import { LoggVy, RadioLoggVy, ModemVy, HjalpVy } from "./ui/ovrigt";
import { VinterVy, EnergiVy, SamverkanVy, OvningVy, MolosVy, OvningsRad } from "./ui/vinter";

type Flik = "lage" | "vinter" | "energi" | "samverkan" | "ovning" | "molos" | "ao" | "resurser" | "tp" | "nat" | "modem" | "logg" | "hjalp" | "falt" | "mintp" | "radiologg";
const FLIKNAMN: Record<Flik, string> = { lage: "Lägesbild", vinter: "Vinter", energi: "Energi", samverkan: "Samverkan", ovning: "Vinterövning", molos: "MOLOS", ao: "Arbetsordrar", resurser: "Resurser", tp: "Trygghetspunkter", nat: "Sambandsnät", modem: "Modem och gränssnitt", logg: "Händelselogg", hjalp: "Hjälp", falt: "Mina arbetsordrar", mintp: "Min trygghetspunkt", radiologg: "Radiologg" };
const ROLLFLIKAR: Record<Roll, Flik[]> = {
  stab: ["lage", "vinter", "energi", "samverkan", "ovning", "ao", "resurser", "tp", "nat", "modem", "logg", "hjalp"],
  falt: ["falt", "vinter", "lage", "nat", "logg", "hjalp"],
  tp: ["mintp", "lage", "energi", "logg", "hjalp"],
  fro: ["nat", "molos", "modem", "radiologg", "energi", "lage", "logg", "hjalp"],
};

export default function App() {
  const st = useStore();
  const s = st.s;
  const [flik, setFlik] = useState<Flik>(() => (location.hash.slice(1) as Flik) in FLIKNAMN ? (location.hash.slice(1) as Flik) : "lage");
  useEffect(() => { store.start(); }, []);
  const flikar = ROLLFLIKAR[s.roll];
  const [rollFor, setRollFor] = useState(s.roll);
  if (rollFor !== s.roll) { setRollFor(s.roll); setFlik(flikar[0]); }
  const aktiv = flikar.includes(flik) ? flik : flikar[0];
  useEffect(() => { history.replaceState(null, "", "#" + aktiv); }, [aktiv]);
  const v = s.net.inst.hastighet;
  const iLuften = st.net.overforingar.filter((o) => o.start <= s.net.simMs && o.slut >= s.net.simMs).length;
  const L = larm(st);
  const roda = L.filter((l) => l.niva === "rod").length;
  const enheter = s.resurser.filter((r) => r.arEnhet);
  return (
    <div className="app">
      <div className="simbanner" role="note">SIMULATOR – INGA RIKTIGA RADIOSÄNDNINGAR · v{VERSION}</div>
      <header className="topp">
        <div className="marke"><img src="assets/logo/beredskapsverket-horizontal-lage-dark.svg" alt="Beredskapsverket Läge m/26" /><span className="vers">Simulator v{VERSION}</span></div>
        <div className="kontroller">
          <div className="klocka" title="Sambandsnätets simuleringsklocka"><span>Nätklocka</span><b className="mono">{datumKlocka(st.nu())}</b></div>
          <label className="hast">Nättempo<select value={v} onChange={(e) => st.inst("hastighet", Number(e.target.value))}><option value={0}>Paus</option><option value={0.25}>0,25×</option><option value={0.5}>0,5×</option><option value={1}>1×</option><option value={2}>2×</option><option value={4}>4×</option></select></label>
          <label className="roll">Roll<select value={s.roll} onChange={(e) => st.satRoll(e.target.value as Roll)}>{(Object.keys(ROLL_NAMN) as Roll[]).map((r) => <option key={r} value={r}>{ROLL_NAMN[r]}</option>)}</select></label>
          {s.roll === "falt" && <label className="roll">Enhet<select value={s.rollEnhet} onChange={(e) => st.satRollEnhet(e.target.value)}>{enheter.map((r) => <option key={r.id} value={r.id}>{r.anrop ?? r.enhet} – {r.namn}</option>)}</select></label>}
          {s.roll === "tp" && <label className="roll">Punkt<select value={s.rollTp} onChange={(e) => st.satRollTp(e.target.value)}>{s.tp.map((t) => <option key={t.id} value={t.id}>{t.namn}</option>)}</select></label>}
          <button className="btn" onClick={() => { if (confirm("Återställa scenariot? Alla ändringar i den här webbläsaren försvinner.")) st.aterstall(); }}>Återställ</button>
        </div>
      </header>
      <div className="statusrad">
        <span className={s.net.fel.internetNere ? "nere" : "ok"}>Internet {s.net.fel.internetNere ? "NERE" : "OK"}</span>
        <span className={s.net.fel.mobilNere ? "nere" : "ok"}>Mobilnät {s.net.fel.mobilNere ? "NERE" : "OK"}</span>
        <span className={iLuften ? "luft" : ""}>{iLuften ? "● " + iLuften + " sändningar i luften" : "Tyst i nätet"}</span>
        <span>{s.net.meddelanden.filter((m) => m.status === "sänds").length} meddelanden under sändning</span>
        <span className={roda ? "nere" : ""}>{L.length} larm{roda ? " (" + roda + " röda)" : ""}</span>
      </div>
      <OvningsRad st={st} />
      <nav className="flikar" aria-label="Vyer">{flikar.map((f) => <button key={f} className={f === aktiv ? "aktiv" : ""} onClick={() => setFlik(f)}>{FLIKNAMN[f]}</button>)}</nav>
      <main className="innehall">
        {aktiv === "lage" && <LageVy st={st} />}
        {aktiv === "vinter" && <VinterVy st={st} />}
        {aktiv === "energi" && <EnergiVy st={st} />}
        {aktiv === "samverkan" && <SamverkanVy st={st} />}
        {aktiv === "ovning" && <OvningVy st={st} />}
        {aktiv === "molos" && <MolosVy st={st} />}
        {aktiv === "ao" && <OrderVy st={st} />}
        {aktiv === "resurser" && <ResursVy st={st} />}
        {aktiv === "tp" && <TPVy st={st} />}
        {aktiv === "nat" && <SambandsVy st={st} standardFran={s.roll === "falt" ? (st.resurs(s.rollEnhet)?.nodId ?? "KH") : "KH"} />}
        {aktiv === "modem" && <ModemVy st={st} />}
        {aktiv === "logg" && <LoggVy st={st} />}
        {aktiv === "hjalp" && <HjalpVy st={st} />}
        {aktiv === "falt" && <FaltVy st={st} />}
        {aktiv === "mintp" && <TPRollVy st={st} />}
        {aktiv === "radiologg" && <RadioLoggVy st={st} />}
      </main>
      <footer className="fot">Beredskapsverket Läge m/26 · simulator v{VERSION} · övning: Mölndal vinter – platser och fordon är exempel, inte Mölndals stads verkliga planering · data sparas bara i din webbläsare · <a href="https://jejdee1.github.io/radioverket/beredskapsverket.html">Om konceptet</a> · <a href="https://github.com/JejDee1/beredskapsverket">Källkod</a></footer>
    </div>
  );
}
