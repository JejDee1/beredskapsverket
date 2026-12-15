// Händelselogg, radiologg, modem och hjälp.
import React, { useState } from "react";
import { BEARERS, BEARER_LIST, LoggKat, MODEMTYPER, ModemTyp, modemBarare, NODTYP_NAMN } from "../model";
import { Store } from "../store";
import { Chip, Panel, datumKlocka, klocka, ladda, sek } from "./util";
import { sandtid } from "../net";

function fnv(s: string) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, "0"); }

export function LoggVy({ st }: { st: Store }) {
  const [kat, setKat] = useState<LoggKat | "alla">("alla");
  const [sok, setSok] = useState("");
  const [kontroll, setKontroll] = useState<string>("");
  const L = st.s.logg;
  const lista = L.filter((l) => (kat === "alla" || l.kat === kat) && (!sok || (l.text + l.aktor).toLowerCase().includes(sok.toLowerCase()))).slice().reverse().slice(0, 400);
  const kontrollera = () => {
    let fel = 0;
    for (let i = 1; i < L.length; i++) { const l = L[i]; if (fnv(L[i - 1].hash + l.nr + l.tid + l.kat + l.aktor + l.text) !== l.hash) fel++; }
    setKontroll(fel ? "⚠ " + fel + " poster stämmer inte med kedjan" : "✓ Kedjan är intakt (" + L.length + " poster)");
  };
  const exportera = () => ladda("beredskapsverket-logg.csv", "nr;tid;kategori;aktör;text;hash\n" + L.map((l) => [l.nr, new Date(l.tid).toISOString(), l.kat, l.aktor, '"' + l.text.replace(/"/g, '""') + '"', l.hash].join(";")).join("\n"), "text/csv");
  return (
    <Panel titel="Händelselogg" extra={<div className="rad"><button className="btn liten" onClick={kontrollera}>Kontrollera kedjan</button><button className="btn liten" onClick={exportera}>Exportera CSV</button><button className="btn liten" onClick={() => window.print()}>Skriv ut</button></div>}>
      <div className="rad wrap">
        <select value={kat} onChange={(e) => setKat(e.target.value as LoggKat | "alla")} aria-label="Kategori"><option value="alla">Alla kategorier</option>{(["ARBETSORDER", "NÄT", "RESURS", "TP", "MODEM", "ROLL", "SYSTEM"] as LoggKat[]).map((k) => <option key={k}>{k}</option>)}</select>
        <input placeholder="Sök i loggen…" value={sok} onChange={(e) => setSok(e.target.value)} />
        {kontroll && <span className="liten">{kontroll}</span>}
      </div>
      <p className="mute liten">Varje post får en kontrollsumma som bygger på föregående post (hashkedja), så att ändringar i efterhand syns. Allt som görs i systemet loggas automatiskt.</p>
      <div className="tabellram"><table className="tabell logg">
        <thead><tr><th>#</th><th>Tid</th><th>Kategori</th><th>Aktör</th><th>Händelse</th><th>Hash</th></tr></thead>
        <tbody>{lista.map((l) => <tr key={l.nr}><td>{l.nr}</td><td className="mono">{klocka(l.tid)}</td><td><span className={"kat k" + l.kat.replace("Ä", "A")}>{l.kat}</span></td><td>{l.aktor}</td><td>{l.text}</td><td className="mono mute">{l.hash}</td></tr>)}</tbody>
      </table></div>
    </Panel>
  );
}

export function RadioLoggVy({ st }: { st: Store }) {
  const kod = (id: string) => st.nod(id)?.kod ?? id;
  const ms = st.s.net.meddelanden;
  return (
    <Panel titel="Radiologg och telegram" extra={<button className="btn liten" onClick={() => ladda("radiologg.txt", ms.map((m) => klocka(st.s.startTid + m.skapad) + "  " + m.status.toUpperCase().padEnd(11) + m.kodad).join("\n"))}>Exportera</button>}>
      <p className="mute liten">Alla meddelanden i det kompakta BV1-formatet, så som de går på luften. Formatet är preliminärt och förfinas när FRONET-manualen finns.</p>
      <div className="tabellram"><table className="tabell">
        <thead><tr><th>Tid</th><th>Ref</th><th>Från → till</th><th>Status</th><th>Försök</th><th>Telegram</th></tr></thead>
        <tbody>{ms.map((m) => <tr key={m.id}><td className="mono">{klocka(st.s.startTid + m.skapad)}</td><td>{m.ref}</td><td>{kod(m.fran)} → {kod(m.till)}</td><td><Chip s={m.status} /></td><td>{m.forsok.map((f) => f.lage[0]).join("")}</td><td className="mono kodad">{m.kodad}</td></tr>)}</tbody>
      </table></div>
    </Panel>
  );
}

export function ModemVy({ st }: { st: Store }) {
  const [nodId, setNod] = useState("KH");
  const [nyTyp, setNyTyp] = useState<ModemTyp>("direwolf");
  const n = st.nod(nodId);
  return (
    <div className="tvakol modemvy">
      <div>
        <Panel titel="Modem och gränssnitt per station">
          <div className="nodval">{st.s.net.noder.map((x) => <button key={x.id} className={x.id === nodId ? "aktiv" : ""} onClick={() => setNod(x.id)}>{x.kod}</button>)}</div>
          {n && <>
            <h3>{n.namn} <span className="mute liten">({NODTYP_NAMN[n.typ]}, {n.repeterar ? "repeater" : "klient"})</span></h3>
            {n.modem.map((m) => {
              const def = MODEMTYPER[m.typ]; const b = BEARERS[modemBarare(m)];
              return (
                <div key={m.id} className={"modemkort" + (m.aktiv ? "" : " av")} style={{ borderLeftColor: b.farg }}>
                  <div className="rad mellan"><b>{def.namn}</b><span className="bchip" style={{ borderColor: b.farg }}>Bärare: {b.kort}</span></div>
                  <div className="formgrid">
                    <label className="check"><input type="checkbox" checked={m.aktiv} onChange={(e) => { st.andraModem(n.id, m.id, { aktiv: e.target.checked }); st.modemLogg(n.id, m.id); }} /> Aktiv</label>
                    {m.typ !== "ip" && <label>Anropssignal<input value={m.anrop} onChange={(e) => st.andraModem(n.id, m.id, { anrop: e.target.value.toUpperCase() })} onBlur={() => st.modemLogg(n.id, m.id)} /></label>}
                    <label>Gränssnitt<select value={m.granssnitt} onChange={(e) => { const g = def.granssnitt.find((x) => x.namn === e.target.value); st.andraModem(n.id, m.id, { granssnitt: e.target.value, adress: g?.standardAdress ?? m.adress }); st.modemLogg(n.id, m.id); }}>{def.granssnitt.map((g) => <option key={g.namn}>{g.namn}</option>)}</select></label>
                    <label>{m.typ === "kpc3" || m.typ === "meshcore-kiss" ? "Port / serieinställning" : "Adress:port"}<input value={m.adress} onChange={(e) => st.andraModem(n.id, m.id, { adress: e.target.value })} onBlur={() => st.modemLogg(n.id, m.id)} /></label>
                    <label>Hastighet / läge<select value={m.hastighet} onChange={(e) => { st.andraModem(n.id, m.id, { hastighet: e.target.value }); st.modemLogg(n.id, m.id); }}>{def.hastigheter.map((h) => <option key={h.varde} value={h.varde}>{h.etikett}</option>)}</select></label>
                    {m.typ === "ip" && <label>Anslutning<select value={m.ipNat ?? "fast"} onChange={(e) => { st.andraModem(n.id, m.id, { ipNat: e.target.value as "fast" | "mobil" }); st.modemLogg(n.id, m.id); }}><option value="fast">Fast internet</option><option value="mobil">Mobilnät</option></select></label>}
                    {m.typ === "meshcore-kiss" && <label className="bred">LoRa-parametrar<input value={m.extra ?? ""} onChange={(e) => st.andraModem(n.id, m.id, { extra: e.target.value })} /></label>}
                  </div>
                  <div className="rad mellan"><span className="mute liten">Simulerat: {b.rackviddKm === Infinity ? "obegränsad räckvidd" : "räckvidd " + b.rackviddKm + " km"} · 120 byte ≈ {sek(sandtid(120, b.id, b.bitarPerS))} per hopp{b.arq ? " · ARQ" : ""}</span><button className="btn liten fara" onClick={() => st.taBortModem(n.id, m.id)}>Ta bort</button></div>
                </div>
              );
            })}
            <div className="rad"><select value={nyTyp} onChange={(e) => setNyTyp(e.target.value as ModemTyp)} aria-label="Modemtyp">{(Object.keys(MODEMTYPER) as ModemTyp[]).map((t) => <option key={t} value={t}>{MODEMTYPER[t].namn}{MODEMTYPER[t].rekommenderad ? " (rekommenderas)" : ""}</option>)}</select><button className="btn prim" onClick={() => st.laggTillModem(n.id, nyTyp)}>Lägg till modem</button></div>
          </>}
        </Panel>
        <Panel titel="Bärare i simuleringen">
          <div className="tabellram"><table className="tabell kompakt"><thead><tr><th>Bärare</th><th>Räckvidd</th><th>Takt</th><th>Kommer från</th></tr></thead><tbody>
            {BEARER_LIST.map((b) => { const d = BEARERS[b]; const fran = (Object.values(MODEMTYPER)).filter((m) => m.hastigheter.some((h) => h.barare === b)).map((m) => m.kort).join(", "); return <tr key={b}><td><i className="lgl" style={{ background: d.farg }} />{d.namn}</td><td>{d.rackviddKm === Infinity ? "–" : d.rackviddKm + " km"}</td><td>{d.bitarPerS >= 10000 ? Math.round(d.bitarPerS / 1000) + " kbit/s" : d.bitarPerS + " bit/s"}</td><td>{fran}</td></tr>; })}
          </tbody></table></div>
        </Panel>
      </div>
      <div>
        {(Object.keys(MODEMTYPER) as ModemTyp[]).map((t) => { const d = MODEMTYPER[t]; return (
          <article key={t} className={"refkort" + (d.rekommenderad ? " rek" : "")}>
            <header><h3>{d.namn}</h3>{d.rekommenderad && <span className="chip gron">Rekommenderas</span>}</header>
            <p>{d.beskrivning}</p>
            <p className="liten"><b>Gränssnitt:</b> {d.granssnitt.map((g) => g.namn + " (" + g.standardAdress + ")").join(" · ")}</p>
            <p className="liten"><b>En riktig drivrutin behöver:</b> {d.verkligDrivrutin}</p>
          </article>); })}
        <Panel titel="Simulerat nu – riktigt senare">
          <p>I v0.1 är alla modem simulerade i webbläsaren. Varje modem har ändå samma inställningar som det riktiga gränssnittet (KISS, AGWPE, VARA:s TCP-portar), så att riktiga drivrutiner kan kopplas in senare utan att resten av programmet ändras.</p>
          <p>En webbläsare kan inte öppna TCP-uttag eller serieportar fritt. Vägarna framåt är en liten lokal brygga (WebSocket ↔ TCP/seriell) på stationsdatorn, eller Web Serial i Chrome/Edge för KISS-modem på serieport (KPC-3, MeshCore).</p>
        </Panel>
      </div>
    </div>
  );
}

export function HjalpVy({ st }: { st: Store }) {
  void st;
  return (
    <div className="hjalp">
      <Panel titel="Övning Vinter 27 – Mölndal">
        <p className="gultext">ÖVNING – platser och fordon är exempel, inte Mölndals stads verkliga planering.</p>
        <ol>
          <li>Gå till <b>Vinterövning</b> och tryck <b>Spela</b>. Övningsklockan börjar tors 14 jan 2027 kl 04.00 och går 3 övningsminuter per sekund (ändra tempot i raden ovanför flikarna).</li>
          <li>Under <b>Vinter</b> ser du sträckorna i prioklasser, fordonen och väder. Klicka på en sträcka och tryck <b>Tilldela</b> eller <b>Fördela om</b> för att styra själv, eller stäng av den automatiska fördelningen. Filtrera fordon på förmåga (plog, saltspridare, sandspridare, lastning, lyft …).</li>
          <li>Under <b>Energi</b> följer du Mölndal Energis nät. Vid avbrottet faller IP i drabbade områden – trafiken går över radio.</li>
          <li>Under <b>Samverkan</b> begär du resurser från Härryda, Göteborg och Kungsbacka, lånar ut egna, följer gemensamma händelser och skickar <b>begäran om stöd</b> till Hemvärnet.</li>
          <li>Avmarkera <b>Stabens beslut fattas automatiskt</b> för att själv fatta besluten i manuset. Utfallet (väntetider per prio, tid till återställning, ledtider) visas under <b>Vinterövning</b>.</li>
          <li>Byt roll till <b>FRO-sambandsoperatör</b> och öppna <b>MOLOS</b> för Svenska kraftnäts mobila lednings- och sambandsstöd.</li>
        </ol>
        <p className="liten mute">Verkliga uppgifter: trygghetspunkternas adresser (molndal.se), stadshusets adress Göteborgsvägen 11–17, Stadsservice Skedebrogatan 1 och Mölndal Energi Aminogatan 21. Allt annat är exempel. Väder är simulerat; SMHI:s öppna data och Trafikverkets VViS är planerade.</p>
      </Panel>
      <Panel titel="Sambandsdemo på fem minuter">
        <ol>
          <li>Gå till <b>Arbetsordrar</b>, skapa en order till t.ex. <i>MÖ-PLOG 11</i> och tryck <b>Skicka</b>. Följ den på kartan under <b>Sambandsnät</b>.</li>
          <li>Under <b>Sambandsnät</b>, kryssa i <b>Internet nere</b> och <b>Mobilnät nere</b>. Skicka ett meddelande till <i>TP3 Almåshallen</i> i Lindome. Nu går trafiken över radio.</li>
          <li>Klicka på repeatern som vägen gick via (t.ex. <i>R2</i> Balltorp eller <i>R3</i> Lindome) och tryck <b>Slå ut nod</b>. Skicka igen. De första försöken längs den gamla vägen misslyckas, vägen nollställs och en flood hittar en ny väg.</li>
          <li>Klicka på <i>KH</i>, välj <b>Lås en manuell väg</b> och bestäm själv vilka hopp trafiken ska ta. Eller kryssa i <b>Manuell väg</b> när du skickar.</li>
          <li>Byt roll uppe till höger till <b>Fältenhet</b> och rapportera ordern som påbörjad och klar. Statusen når staben först när rapporten kommit fram över nätet.</li>
        </ol>
      </Panel>
      <Panel titel="Så fungerar den automatiska routingen (som MeshCore)">
        <p><b>Första gången</b> ett meddelande skickas till en mottagare finns ingen känd väg. Då skickas det som <b>flood</b>: avsändaren sänder på alla sina bärare, och varje <b>repeater</b> som hör det första gången skriver in sig i vägen och sänder vidare efter en kort slumpad paus. Har en repeater redan hört paketet kastas det (dubblettspärr). Max antal hopp sätter stopp för spridningen.</p>
        <p>Mottagaren tar det exemplar som kom först – oftast den snabbaste vägen – och skickar tillbaka en <b>PATH-retur</b> med vägen och en kvittens. Båda ändar lär sig vägen och sparar den i sin <b>rutttabell</b>.</p>
        <p><b>Nästa gång</b> skickas meddelandet <b>direkt</b> längs den sparade vägen. Bara repeatrarna i vägen sänder vidare, i tur och ordning. Det sparar mycket sändtid jämfört med flood.</p>
        <p>Uteblir kvittensen görs nya försök längs vägen (standard 3). Fungerar det ändå inte <b>nollställs vägen</b> och meddelandet skickas som flood igen, så att en ny väg hittas runt en trasig repeater eller ett stört band. Allt loggas.</p>
        <p><b>Klienter</b> (t.ex. fältenheter och trygghetspunkter) vidarebefordrar aldrig, bara repeatrar och sambandsstationer gör det. Det är samma uppdelning som i MeshCore (repeater och companion).</p>
        <p><b>Skillnad mot MeshCore:</b> här har varje länk flera bärare – IP, LoRa, VHF/UHF-packet och HF – och varje hopp väljer den bästa tillåtna bäraren. MeshCore använder korta hash-prefix av nycklar i vägen, simulatorn använder nodkoder.</p>
      </Panel>
      <Panel titel="Manuell styrning">
        <ul>
          <li><b>Lås väg</b> per nod och mål (klicka på en nod i kartan). En låst väg skrivs inte över av inlärning.</li>
          <li><b>Manuell väg</b> per meddelande eller arbetsorder.</li>
          <li><b>Bärarpolicy</b>: föredra, tillåt, undvik eller förbjud varje bärare. Per meddelande finns snabbval som <i>Endast radio</i> och <i>Undvik HF</i>.</li>
          <li><b>Spärra nod</b> (den vidarebefordrar inte) eller <b>spärra länk</b> mellan två noder.</li>
          <li><b>Max hopp</b>, antal försök längs väg och som flood, och om flood ska användas som reserv när en låst väg slutar fungera.</li>
        </ul>
      </Panel>
      <Panel titel="Meddelandeformatet BV1 (preliminärt)">
        <p className="mono kodad">BV1 AO 0007 P1 KH&gt;SS 151407 Ploga P1 Göteborgsvägen*3F2A</p>
        <p>Typ (AO arbetsorder, LR lägesrapport, TX fritext, KV kvittens/status), referens, prioritet, från&gt;till, datum-tidgrupp (DDTTMM) och text, avslutat med CRC16. Formatet förfinas när FRONET-manualen finns.</p>
      </Panel>
      <Panel titel="Begränsningar">
        <ul>
          <li>Allt är simulerat. Inga riktiga radiosändningar, inga riktiga modem anslutna.</li>
          <li>Räckvidd beräknas bara på avstånd. Terräng, antennhöjd, krockar mellan samtidiga sändningar och HF-propagation (tid på dygnet) är förenklade eller saknas.</li>
          <li>Ingen kryptering, inloggning eller behörighetsnivåer ännu. Data sparas bara i den här webbläsaren.</li>
          <li>Vintermodellen är förenklad: fasta hastigheter, schablon för saltåtgång och en förenklad passgräns på 10 h (inte kör- och vilotidsreglerna). Elnät, sårbarhetssiffror och ledtider för Hemvärnet, MOLOS och lån är antaganden.</li>
          <li>Sambandsnätet och vinterövningen har var sin klocka: nätklockan (sekunder) och övningsklockan (minuter).</li>
        </ul>
      </Panel>
    </div>
  );
}
