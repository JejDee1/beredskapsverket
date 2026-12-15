// Schematisk karta över Mölndal med grannkommuner (SVG, fungerar helt offline).
// Gränser, vägar och elnät är förenklade och endast för övning.
import React, { useEffect, useRef, useState } from "react";
import * as Lf from "leaflet";
import { BEARERS, BearerId, NetNode } from "../model";
import { Lank, allaLankar, lankNyckel } from "../net";
import { Store } from "../store";
import { km, KARTA_KM_B, KARTA_KM_H, MOLNDAL, GRANNAR, STORVAGAR, VATTEN, ORTER, LON0, LAT0, KM_PER_LON, KM_PER_LAT } from "../geo";
import { PRIO_REGLER, Strack } from "../vinter";

export const S = 36; // px per km
export const W = Math.round(KARTA_KM_B * S), H = Math.round(KARTA_KM_H * S);

export interface Lager { grans: boolean; lankar: boolean; strackor: boolean; fordon: boolean; el: boolean; fjv: boolean; handelser: boolean; }
export const LAGER_NAMN: Record<keyof Lager, string> = { grans: "Kommungränser (förenklade)", lankar: "Radiolänkar", strackor: "Snöröjningssträckor", fordon: "Fordon", el: "Elnätsområden", fjv: "Fjärrvärme (schematisk)", handelser: "Händelser" };
const STANDARD: Record<"lage" | "nat" | "vinter" | "energi", Lager> = {
  lage: { grans: true, lankar: true, strackor: true, fordon: true, el: true, fjv: false, handelser: true },
  nat: { grans: true, lankar: true, strackor: false, fordon: false, el: false, fjv: false, handelser: false },
  vinter: { grans: true, lankar: false, strackor: true, fordon: true, el: false, fjv: false, handelser: true },
  energi: { grans: true, lankar: false, strackor: false, fordon: false, el: true, fjv: true, handelser: true },
};
export function standardLager(l: keyof typeof STANDARD) { return { ...STANDARD[l] }; }

export interface Proj { ll: (lon: number, lat: number) => { x: number; y: number }; kmPx: number; geo: boolean; }
const SCHEMA: Proj = { ll: (lon, lat) => { const [x, y] = km(lon, lat); return { x: x * S, y: y * S }; }, kmPx: S, geo: false };
export const kmTillLL = (x: number, y: number): [number, number] => [LON0 + x / KM_PER_LON, LAT0 - y / KM_PER_LAT];

const FARG: Record<string, string> = { kommunhus: "#E8731C", trygghetspunkt: "#3FD18A", faltenhet: "#F4F1E8", fro: "#0069B4", repeater: "#F7C922", vattenverk: "#5FB0EA", elverk: "#FF8A65", lansstyrelse: "#B07CFF", depa: "#FFB547", sjukhus: "#FF6B8A", vardboende: "#9EE6C0", energi: "#FF8A65", entreprenor: "#C9B79C", grannkommun: "#B07CFF", molos: "#4FC3F7", hemvarnet: "#7DA453" };

function Symbol({ n, vald, sparrad, p }: { n: NetNode; vald: boolean; sparrad: boolean; p: { x: number; y: number } }) {
  const { x, y } = p;
  const dod = !n.igang;
  const fyll = dod ? "#3A4A60" : FARG[n.typ] ?? "#A9BDD8";
  let form: React.ReactNode;
  switch (n.typ) {
    case "kommunhus": case "grannkommun": case "lansstyrelse": form = <rect x={-10} y={-10} width={20} height={20} rx={3} fill={fyll} stroke="#0B1F3A" strokeWidth={2} />; break;
    case "trygghetspunkt": case "vardboende": form = <path d="M-10,2 L0,-10 L10,2 L10,9 L-10,9 Z" fill={fyll} stroke="#0B1F3A" strokeWidth={2} />; break;
    case "repeater": form = <path d="M0,-12 L9,8 L-9,8 Z" fill={fyll} stroke="#0B1F3A" strokeWidth={2} />; break;
    case "fro": case "molos": form = <path d="M0,-11 L11,0 L0,11 L-11,0 Z" fill={fyll} stroke="#F4F1E8" strokeWidth={2} />; break;
    case "faltenhet": case "hemvarnet": form = <circle r={8} fill={fyll} stroke="#0B1F3A" strokeWidth={2} />; break;
    case "sjukhus": form = <path d="M-3,-10 H3 V-3 H10 V3 H3 V10 H-3 V3 H-10 V-3 H-3 Z" fill={fyll} stroke="#0B1F3A" strokeWidth={1.5} />; break;
    default: form = <rect x={-10} y={-8} width={20} height={16} rx={6} fill={fyll} stroke="#0B1F3A" strokeWidth={2} />;
  }
  return (
    <g transform={"translate(" + x + "," + y + ")"} className="nodsym">
      {vald && <circle r={19} fill="none" stroke="#F7C922" strokeWidth={2.5} strokeDasharray="4 3" />}
      {sparrad && <circle r={15} fill="none" stroke="#FF5D5D" strokeWidth={2} strokeDasharray="2 3" />}
      {form}
      {n.repeterar && !dod && <circle cx={10} cy={-10} r={3.5} fill="#0B1F3A" stroke="#F7C922" strokeWidth={1.5}><title>Repeater</title></circle>}
      {dod && <path d="M-8,-8 L8,8 M8,-8 L-8,8" stroke="#FF5D5D" strokeWidth={3} />}
      <text y={23} textAnchor="middle" className="nodkod">{n.kod}</text>
    </g>
  );
}

export function strackFarg(x: Strack) {
  if (x.ansvar === "TRV") return "#7F93AE";
  if (x.tilldelad) return "#F7A13A";
  if (x.behovSedan != null) return "#FF5D5D";
  if (x.snodjup >= PRIO_REGLER[x.prio].startCm * 0.6 || x.halka >= 0.45) return "#F7C922";
  return "#3FD18A";
}
const FORDONFARG: Record<string, string> = { ledig: "#3FD18A", "på väg": "#F7C922", arbetar: "#F7A13A", tankar: "#5FB0EA", vila: "#B07CFF", utlånad: "#7F93AE", "ej tillgänglig": "#3A4A60" };

type KartProps = { st: Store; lage: "lage" | "nat" | "vinter" | "energi"; vald?: string; valj?: (id: string) => void; markVag?: { fran: string; vag: string[]; till: string }; lager?: Lager; valjStrack?: (id: string) => void; valdStrack?: string };
function KartRitning({ st, lage, vald, valj, markVag, lager, valjStrack, valdStrack, pr, storlek }: KartProps & { pr: Proj; storlek?: { w: number; h: number } }) {
  const L = lager ?? STANDARD[lage];
  const px = pr.ll;
  const pts = (p: [number, number][]) => p.map(([lo, la]) => { const q = px(lo, la); return q.x.toFixed(1) + "," + q.y.toFixed(1); }).join(" ");
  const kp = (x: number, y: number) => pr.geo ? px(...kmTillLL(x, y)) : { x: x * S, y: y * S };
  const pos = (n: NetNode) => pr.geo ? px(...kmTillLL(n.x, n.y)) : { x: Math.max(12, Math.min(W - 12, n.x * S)), y: Math.max(12, Math.min(H - 30, n.y * S)) };
  const aktiv = (e: boolean) => (pr.geo && e ? { pointerEvents: "auto" as const } : {});
  const s = st.s.net, v = st.s.vinter;
  const noder = s.noder;
  const byId = new Map(noder.map((n) => [n.id, n]));
  const grupper = new Map<string, Lank[]>();
  if (L.lankar) for (const l of allaLankar(s)) { const k = lankNyckel(l.a, l.b); const a = grupper.get(k) ?? []; a.push(l); grupper.set(k, a); }
  const t = s.simMs;
  const ov = L.lankar || lage === "nat" ? st.net.overforingar.filter((o) => o.start <= t + 1 && o.slut + 900 >= t) : [];
  const offs = (a: NetNode, b: NetNode, i: number, n: number) => {
    const p = pos(a), q = pos(b); const dx = q.x - p.x, dy = q.y - p.y; const Ln = Math.hypot(dx, dy) || 1;
    const o = (i - (n - 1) / 2) * 3.2; return { x1: p.x - (dy / Ln) * o, y1: p.y + (dx / Ln) * o, x2: q.x - (dy / Ln) * o, y2: q.y + (dx / Ln) * o };
  };
  const vagPts = markVag ? [markVag.fran, ...markVag.vag, markVag.till].map((id) => byId.get(id)).filter(Boolean) as NetNode[] : [];
  const me = byId.get("ME");
  const tunn = lage === "nat" ? false : lage !== "lage";
  return (
    <svg className={"karta" + (pr.geo ? " geo" : "")} {...(pr.geo ? { width: storlek?.w ?? 0, height: storlek?.h ?? 0 } : { viewBox: "0 0 " + W + " " + H })} role="img" aria-label={pr.geo ? "Kartöverlägg: noder, fordon, sträckor och elnät (övning)" : "Schematisk karta över Mölndal med grannkommuner (övning)"}>
      <defs>
        <pattern id="rutnat" width={5 * S} height={5 * S} patternUnits="userSpaceOnUse"><path d={"M " + 5 * S + " 0 L 0 0 0 " + 5 * S} fill="none" stroke="#1A3355" strokeWidth={1} /></pattern>
        <filter id="glod"><feGaussianBlur stdDeviation="2.2" /></filter>
      </defs>
      {!pr.geo && <><rect width={W} height={H} fill="#0C1E36" />
      <rect width={W} height={H} fill="url(#rutnat)" /></>}
      {L.grans && <>
        <polygon points={pts(MOLNDAL)} fill={pr.geo ? "none" : "#11294A"} stroke={pr.geo ? "#F7C922" : "#5F7FA8"} strokeOpacity={pr.geo ? 0.85 : 1} strokeWidth={2} strokeDasharray="8 5"><title>Mölndals kommungräns (OpenStreetMap, förenklad)</title></polygon>
        {!pr.geo && GRANNAR.map((g) => { const p = px(g.lon, g.lat); return <text key={g.namn} x={p.x} y={pr.geo ? p.y : Math.min(H - 34, p.y)} textAnchor="middle" className="ort grann">{g.namn}</text>; })}
        {!pr.geo && <text x={px(12.16, 57.62).x} y={px(12.16, 57.62).y} textAnchor="middle" className="ort grann molndal">MÖLNDAL</text>}
      </>}
      {!pr.geo && VATTEN.map((w) => <polyline key={w.namn} points={pts(w.pts)} fill="none" stroke="#0F3B63" strokeWidth={w.bred * 1.6}><title>{w.namn} (ungefärlig)</title></polyline>)}
      {!pr.geo && STORVAGAR.map((r) => { const p = px(...r.pts[1]); return <g key={r.namn}><polyline points={pts(r.pts)} fill="none" stroke="#3B5F8C" strokeWidth={5} strokeLinecap="round" /><text x={p.x + 8} y={p.y} className="ort vag">{r.namn}</text></g>; })}
      {!pr.geo && ORTER.map((o) => { const p = px(o.lon, o.lat); return <text key={o.namn} x={p.x} y={p.y} textAnchor="middle" className="ort">{o.namn}</text>; })}
      {L.el && v.omraden.map((o) => { const p = px(o.lon, o.lat); return <g key={o.id}><circle cx={p.x} cy={p.y} r={o.rKm * pr.kmPx} fill={o.avbrott ? "#FF5D5D" : "#5FB0EA"} fillOpacity={o.avbrott ? 0.22 : 0.06} stroke={o.avbrott ? "#FF5D5D" : "#5FB0EA"} strokeOpacity={0.6} strokeDasharray="3 4"><title>{o.namn + " · nätstation " + o.natstation + " (schematisk) · " + o.kunder + " kunder" + (o.avbrott ? " · STRÖMLÖST" : "")}</title></circle><text x={p.x} y={p.y - o.rKm * pr.kmPx + 13} textAnchor="middle" className={"etik" + (o.avbrott ? " rodtext" : " mute")}>{o.natstation}{o.avbrott ? " ⚡ AVBROTT" : ""}</text></g>; })}
      {L.fjv && me && v.omraden.filter((o) => o.fjv).map((o) => { const p = px(o.lon, o.lat), q = pos(me); return <line key={"f" + o.id} x1={q.x} y1={q.y} x2={p.x} y2={p.y} stroke="#FF8A65" strokeWidth={2} strokeDasharray="10 4 2 4" strokeOpacity={0.7}><title>Fjärrvärme till {o.namn} (schematisk)</title></line>; })}
      {L.el && v.ledningsgator.map((g) => { const farg = g.status === "skadad" ? "#FF5D5D" : g.status === "röjs" ? "#F7A13A" : g.status === "röjd" ? "#3FD18A" : "#5F7FA8"; const p = px(...g.pts[0]); return <g key={g.id}><polyline points={pts(g.pts)} fill="none" stroke={farg} strokeWidth={g.status === "hel" ? 1.5 : 3} strokeDasharray="1 5" strokeLinecap="round" strokeOpacity={0.9}><title>{g.namn + " · " + g.status + (g.status !== "hel" ? " · kvar " + g.kvarKm.toFixed(1) + " km" : "")}</title></polyline><polyline points={pts(g.pts)} fill="none" stroke={farg} strokeWidth={1} strokeOpacity={0.5} /><text x={p.x - 4} y={p.y - 6} className="etik mute">{g.id}</text></g>; })}
      {L.strackor && v.strackor.map((x) => (
        <g key={x.id} onClick={() => valjStrack?.(x.id)} style={{ cursor: valjStrack ? "pointer" : undefined, ...aktiv(true) }}>
          {valdStrack === x.id && <polyline points={pts(x.pts)} fill="none" stroke="#F4F1E8" strokeWidth={12} strokeOpacity={0.35} strokeLinecap="round" />}
          <polyline points={pts(x.pts)} fill="none" stroke={strackFarg(x)} strokeWidth={x.ansvar === "TRV" ? 3 : x.prio === 1 ? 6 : x.prio === 2 ? 4.5 : 3} strokeOpacity={tunn || lage === "vinter" ? 0.95 : 0.7} strokeDasharray={x.ansvar === "TRV" ? "6 6" : x.gc ? "2 4" : undefined} strokeLinecap="round"><title>{x.id + " " + x.namn + " · P" + x.prio + " · " + x.snodjup.toFixed(1) + " cm · halka " + Math.round(x.halka * 100) + " %" + (x.tilldelad ? " · tilldelad " + (st.resurs(x.tilldelad)?.anrop ?? "") : "")}</title></polyline>
          {lage === "vinter" && (() => { const p = px(...x.pts[Math.floor(x.pts.length / 2)]); return <text x={p.x + 5} y={p.y - 5} className="etik strk">{x.id}</text>; })()}
        </g>
      ))}
      {L.lankar && <g className={lage === "nat" ? "lankar" : "lankar svaga"}>
        {[...grupper.entries()].map(([k, ls]) => ls.map((l, i) => {
          const a = byId.get(l.a)!, b = byId.get(l.b)!; const c = offs(a, b, i, ls.length);
          return <line key={k + l.barare} {...c} stroke={BEARERS[l.barare].farg} strokeOpacity={lage === "nat" ? 0.25 + 0.6 * l.kval : 0.16} strokeWidth={lage === "nat" ? 2 : 1.1} strokeDasharray={BEARERS[l.barare].hf ? "7 5" : l.barare === "IP" ? "2 4" : undefined}><title>{a.kod + "–" + b.kod + " · " + BEARERS[l.barare].namn + " · " + l.km.toFixed(1) + " km · kvalitet " + Math.round(l.kval * 100) + " %"}</title></line>;
        }))}
      </g>}
      {s.fel.sparradeLankar.map((k) => { const [a, b] = k.split("|").map((x) => byId.get(x)); if (!a || !b) return null; const p = pos(a), q = pos(b); return <g key={k}><line x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke="#FF5D5D" strokeWidth={2} strokeDasharray="3 6" /><text x={(p.x + q.x) / 2} y={(p.y + q.y) / 2} className="sparrx" textAnchor="middle">⊘</text></g>; })}
      {vagPts.length > 1 && <polyline points={vagPts.map((n) => { const p = pos(n); return p.x + "," + p.y; }).join(" ")} fill="none" stroke="#F7C922" strokeWidth={7} strokeOpacity={0.35} strokeLinejoin="round" />}
      {!pr.geo && <text x={W - 8} y={14} textAnchor="end" className="ort fjarran">LST i Göteborg · Kungsbacka utanför kartan i söder (pil)</text>}
      <g>
        {ov.map((o) => {
          const a = byId.get(o.fran), b = byId.get(o.till); if (!a || !b) return null;
          const p = pos(a), q = pos(b);
          const f = Math.max(0, Math.min(1, (t - o.start) / Math.max(1, o.slut - o.start)));
          const x = p.x + (q.x - p.x) * f, y = p.y + (q.y - p.y) * f;
          const farg = o.ok ? BEARERS[o.barare].farg : "#FF5D5D";
          const efter = t > o.slut;
          if (efter && o.ok) return null;
          return (
            <g key={o.id}>
              {!efter && <line x1={p.x} y1={p.y} x2={x} y2={y} stroke={farg} strokeWidth={o.lage === "DIRECT" ? 3.5 : 2} strokeOpacity={0.8} />}
              {efter ? <text x={q.x + (p.x - q.x) * 0.15} y={q.y + (p.y - q.y) * 0.15} className="tappad" textAnchor="middle" opacity={1 - (t - o.slut) / 900}>✕</text>
                : <><circle cx={x} cy={y} r={o.kind === "DATA" ? 6 : 4.5} fill={farg} filter="url(#glod)" /><circle cx={x} cy={y} r={o.kind === "DATA" ? 4 : 3} fill={o.kind === "DATA" ? farg : "#0B1F3A"} stroke={farg} strokeWidth={1.5} /></>}
            </g>
          );
        })}
      </g>
      {L.handelser && v.handelser.filter((h) => h.status === "aktiv" && h.lon != null).map((h) => { const p = px(h.lon!, h.lat!); return <g key={h.id} transform={"translate(" + p.x + "," + p.y + ")"}><path d="M0,-14 L13,9 L-13,9 Z" fill={h.gemensam ? "#B07CFF" : "#FF5D5D"} stroke="#0B1F3A" strokeWidth={2} /><text y={6} textAnchor="middle" className="hand">!</text><title>{h.rubrik + (h.gemensam ? " (gemensam: " + h.kommuner.join(", ") + ")" : "")}</title></g>; })}
      {noder.map((n) => (
        <g key={n.id} onClick={() => valj?.(n.id)} style={{ cursor: valj ? "pointer" : undefined, ...aktiv(true) }} opacity={tunn && !["KH", "SS", "ME", "TP1", "TP2", "TP3", "R1", "R3", "VB", "SJH", "MOLOS", "BV206", "HAR", "GBG", "KBA", "ENT"].includes(n.id) ? 0.45 : 1}>
          <title>{n.namn + (n.adress ? " · " + n.adress : "") + (n.igang ? "" : " (UTSLAGEN / EJ PÅ PLATS)") + (n.repeterar ? " · repeater" : " · klient") + (!pr.geo && n.y * S > H - 30 ? " · ligger utanför kartan" : "")}</title>
          <Symbol n={n} p={pos(n)} vald={vald === n.id} sparrad={s.fel.sparradeNoder.includes(n.id)} />
          {!pr.geo && n.y * S > H - 30 && <text x={pos(n).x + 16} y={pos(n).y + 4} className="etik mute">↓ utanför kartan</text>}
          {(lage === "lage" || lage === "vinter" || lage === "energi") && <LageEtikett st={st} n={n} p={pos(n)} />}
        </g>
      ))}
      {L.fordon && v.fordon.map((f) => { const r = st.resurs(f.resId); if (!r || f.status === "utlånad") return null; const q = kp(f.pos[0], f.pos[1]); const x = q.x, y = q.y; const molos = f.resId.startsWith("mol"); if (molos && f.status === "ej tillgänglig") return null; return <g key={f.resId} transform={"translate(" + x + "," + y + ")"} style={aktiv(true)}>{molos ? <path d="M0,-9 L9,0 L0,9 L-9,0 Z" fill="#4FC3F7" stroke={FORDONFARG[f.status] ?? "#0B1F3A"} strokeWidth={2.5} /> : <rect x={-6} y={-6} width={12} height={12} rx={2} fill={FORDONFARG[f.status] ?? "#A9BDD8"} stroke="#0B1F3A" strokeWidth={1.5} />}<text x={9} y={4} className="etik fordon">{r.anrop ?? r.id}</text><title>{(r.anrop ?? "") + " · " + r.namn + " · " + f.status + (f.uppdrag ? " · " + f.uppdrag.malText : "")}</title></g>; })}
      {!pr.geo && <><g transform={"translate(16," + (H - 18) + ")"}>
        <line x1={0} y1={0} x2={5 * S} y2={0} stroke="#A9BDD8" strokeWidth={2} /><line x1={0} y1={-4} x2={0} y2={4} stroke="#A9BDD8" /><line x1={5 * S} y1={-4} x2={5 * S} y2={4} stroke="#A9BDD8" />
        <text x={5 * S + 6} y={4} className="ort">5 km · förenklad karta, övning</text>
      </g>
      <g transform={"translate(" + (W - 40) + "," + (H - 46) + ")"}><path d="M0,-14 L6,4 L0,0 L-6,4 Z" fill="#A9BDD8" /><text y={18} textAnchor="middle" className="ort">N</text></g></>}
    </svg>
  );
}

function LageEtikett({ st, n, p }: { st: Store; n: NetNode; p: { x: number; y: number } }) {
  const tp = st.s.tp.find((t) => t.nodId === n.id);
  const { x, y } = p;
  if (tp && (n.typ === "trygghetspunkt" || tp.oppen === "öppen")) {
    const farg = tp.oppen === "öppen" ? "#3FD18A" : tp.oppen === "förberedd" ? "#F7C922" : "#7F93AE";
    const utanStrom = tp.behov.some((b) => b.startsWith("Strömlöst"));
    return <g transform={"translate(" + (x + 13) + "," + (y - 17) + ")"}><rect width={104} height={30} rx={5} fill="#0B1F3A" stroke={utanStrom ? "#FF5D5D" : farg} opacity={0.92} /><text x={6} y={12} className="etik">{(tp.typ === "värmestuga" ? "VS " : "") + tp.oppen.toUpperCase()} · {tp.besokare}/{tp.kapacitet}</text><text x={6} y={25} className={"etik" + (utanStrom ? " rodtext" : " mute")}>{utanStrom ? "⚡ strömlöst" : tp.reservkraft ? "⚡ " + tp.brandstimmar + " h" : "⚡ reservkraft saknas"}</text></g>;
  }
  return null;
}

export function Legend({ lage }: { lage: "lage" | "nat" | "vinter" | "energi" }) {
  return (
    <div className="legend">
      <span><i className="lg kh" />Stab/kommun</span><span><i className="lg tp" />Trygghetspunkt</span><span><i className="lg fro" />FRO/MOLOS</span><span><i className="lg rep" />Repeater</span><span><i className="lg fe" />Fältenhet</span>
      {(lage === "vinter" || lage === "lage") && <><span><i className="lgl" style={{ background: "#3FD18A" }} />Åtgärdad</span><span><i className="lgl" style={{ background: "#F7C922" }} />Bevakas</span><span><i className="lgl" style={{ background: "#FF5D5D" }} />Behov</span><span><i className="lgl" style={{ background: "#F7A13A" }} />Tilldelad</span><span><i className="lgl" style={{ background: "#7F93AE" }} />Statlig väg</span></>}
      {lage === "nat" && (["IP", "LORA", "PKT1200", "PKT9600", "VARAHF", "VARAFM"] as BearerId[]).map((b) => <span key={b}><i className="lgl" style={{ background: BEARERS[b].farg }} />{BEARERS[b].kort}</span>)}
    </div>
  );
}

export function LagerVal({ lager, satt }: { lager: Lager; satt: (l: Lager) => void }) {
  return <div className="lagerval">{(Object.keys(LAGER_NAMN) as (keyof Lager)[]).map((k) => <label key={k}><input type="checkbox" checked={lager[k]} onChange={(e) => satt({ ...lager, [k]: e.target.checked })} />{LAGER_NAMN[k]}</label>)}</div>;
}


// ---------- Verklig karta (Leaflet) med satellitbild, OpenStreetMap och schematisk reserv ----------
type Bas = "satellit" | "osm" | "schema";
const BASNAMN: Record<Bas, string> = { satellit: "Satellit", osm: "Karta (OpenStreetMap)", schema: "Schematisk" };
// Esri World Imagery och etikettöverlägg (ingen API-nyckel). Attribution enligt Esris riktlinjer.
const ESRI_URL = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const ESRI_ETIKETT_URL = "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}";
const ESRI_ATTR = 'Powered by <a href="https://www.esri.com/">Esri</a> · Bilder: Esri, Maxar, Earthstar Geographics och GIS User Community';
const OSM_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const OSM_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-bidragsgivare';
// Kartan är begränsad till Mölndalsområdet.
const GRANSER = Lf.latLngBounds([57.45, 11.78], [57.78, 12.32]);
const START = Lf.latLngBounds([57.548, 11.95], [57.682, 12.24]);
let sparadVy: { c: Lf.LatLng; z: number } | null = null;
let brickorFel = false;
function lasBas(): Bas { try { const b = localStorage.getItem("bv-kartbas"); if (b === "satellit" || b === "osm" || b === "schema") return b; } catch { /* ingen lagring */ } return "satellit"; }

export function Karta(props: KartProps) {
  const [bas, setBas] = useState<Bas>(lasBas);
  const [etiketter, setEtiketter] = useState(true);
  const [fel, setFel] = useState(() => brickorFel || (typeof navigator !== "undefined" && navigator.onLine === false));
  const valjBas = (b: Bas) => { setBas(b); setFel(false); brickorFel = false; try { localStorage.setItem("bv-kartbas", b); } catch { /* ingen lagring */ } };
  const eff: Bas = fel ? "schema" : bas;
  return (
    <div className="kartbehallare">
      <div className="kartbas">
        {(Object.keys(BASNAMN) as Bas[]).map((b) => <button key={b} className={"tagg" + (bas === b ? " vald" : "")} onClick={() => valjBas(b)}>{BASNAMN[b]}</button>)}
        {bas === "satellit" && !fel && <label className="liten"><input type="checkbox" checked={etiketter} onChange={(e) => setEtiketter(e.target.checked)} /> Ortnamn och gränser</label>}
        {fel && bas !== "schema" && <span className="gultext liten">Kartbrickorna kunde inte laddas – schematisk karta visas.</span>}
        <span className="mute liten kartnot">Sträckor, ledningsgator, elnät och sambandsplatser är exempel.</span>
      </div>
      {eff === "schema" ? <KartRitning {...props} pr={SCHEMA} /> : <GeoKarta {...props} bas={eff} etiketter={etiketter} vidFel={() => { brickorFel = true; setFel(true); }} />}
    </div>
  );
}

function GeoKarta(props: KartProps & { bas: "satellit" | "osm"; etiketter: boolean; vidFel: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const kartRef = useRef<Lf.Map | null>(null);
  const [, setTick] = useState(0);
  const [storlek, setStorlek] = useState({ w: 0, h: 0 });
  const felRef = useRef(props.vidFel); felRef.current = props.vidFel;
  useEffect(() => {
    const map = Lf.map(ref.current!, { minZoom: 12, maxZoom: 18, maxBounds: GRANSER, maxBoundsViscosity: 1, zoomAnimation: false, zoomSnap: 0.5 });
    map.attributionControl.setPrefix('<a href="https://leafletjs.com/">Leaflet</a>');
    if (sparadVy) map.setView(sparadVy.c, sparadVy.z); else map.fitBounds(START);
    Lf.control.scale({ imperial: false }).addTo(map);
    kartRef.current = map;
    let raf = 0;
    const upd = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; const sz = map.getSize(); setStorlek({ w: sz.x, h: sz.y }); setTick((t) => t + 1); }); };
    map.on("move zoom resize viewreset", upd);
    map.on("moveend", () => { sparadVy = { c: map.getCenter(), z: map.getZoom() }; });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => map.invalidateSize()) : undefined;
    ro?.observe(ref.current!);
    upd();
    return () => { cancelAnimationFrame(raf); ro?.disconnect(); map.remove(); kartRef.current = null; };
  }, []);
  useEffect(() => {
    const map = kartRef.current; if (!map) return;
    let ok = 0, fel = 0;
    const lager: Lf.TileLayer[] = [];
    const bas = props.bas === "satellit" ? Lf.tileLayer(ESRI_URL, { maxZoom: 18, attribution: ESRI_ATTR }) : Lf.tileLayer(OSM_URL, { maxZoom: 18, attribution: OSM_ATTR });
    bas.on("tileload", () => { ok++; });
    bas.on("tileerror", () => { fel++; if (ok === 0 && fel >= 4) felRef.current(); });
    bas.addTo(map); lager.push(bas);
    if (props.bas === "satellit" && props.etiketter) { const e = Lf.tileLayer(ESRI_ETIKETT_URL, { maxZoom: 18, zIndex: 2, opacity: 0.9 }); e.addTo(map); lager.push(e); }
    const timer = setTimeout(() => { if (ok === 0) felRef.current(); }, 12000);
    return () => { clearTimeout(timer); for (const l of lager) map.removeLayer(l); };
  }, [props.bas, props.etiketter, storlek.w > 0]);
  const map = kartRef.current;
  let pr: Proj | null = null;
  if (map && storlek.w > 0) {
    const ll = (lon: number, lat: number) => { const p = map.latLngToContainerPoint([lat, lon]); return { x: p.x, y: p.y }; };
    const a = ll(12.05, 57.62), b = ll(12.05 + 1 / KM_PER_LON, 57.62);
    pr = { geo: true, ll, kmPx: b.x - a.x };
  }
  return (
    <div className="geokarta">
      <div ref={ref} className="leafletyta" />
      {pr && <div className="overlagg"><KartRitning {...props} pr={pr} storlek={storlek} /></div>}
    </div>
  );
}

