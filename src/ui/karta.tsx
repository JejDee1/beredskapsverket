// Schematisk karta över Exempelkommun (SVG, fungerar helt offline).
import React from "react";
import { BEARERS, BearerId, NetNode } from "../model";
import { Lank, allaLankar, lankNyckel } from "../net";
import { Store } from "../store";

export const S = 20; // px per km
export const W = 44 * S, H = 30 * S;

const ORTER: [string, number, number][] = [
  ["Storbacka", 20, 17.6], ["Norrvik", 9.5, 2.6], ["Åsby", 34, 6.2], ["Lillsjö", 4.2, 27.6], ["Kvarnbo", 37.5, 26.6], ["Hagaberg", 24, 25], ["Tallmo", 12, 7.1], ["Västra skogen", 3, 15.5],
];

function pos(n: NetNode) { return { x: n.x * S, y: n.y * S }; }

function Symbol({ n, vald, sparrad }: { n: NetNode; vald: boolean; sparrad: boolean }) {
  const { x, y } = pos(n);
  const dod = !n.igang;
  const fyll = dod ? "#3A4A60" : ({ kommunhus: "#E8731C", trygghetspunkt: "#3FD18A", faltenhet: "#F4F1E8", fro: "#0069B4", repeater: "#F7C922", vattenverk: "#5FB0EA", elverk: "#FF8A65", lansstyrelse: "#B07CFF" } as const)[n.typ];
  let form: React.ReactNode;
  switch (n.typ) {
    case "kommunhus": form = <rect x={-11} y={-11} width={22} height={22} rx={3} fill={fyll} stroke="#0B1F3A" strokeWidth={2} />; break;
    case "trygghetspunkt": form = <path d="M-11,2 L0,-11 L11,2 L11,10 L-11,10 Z" fill={fyll} stroke="#0B1F3A" strokeWidth={2} />; break;
    case "repeater": form = <path d="M0,-13 L10,9 L-10,9 Z" fill={fyll} stroke="#0B1F3A" strokeWidth={2} />; break;
    case "fro": form = <path d="M0,-12 L12,0 L0,12 L-12,0 Z" fill={fyll} stroke="#F4F1E8" strokeWidth={2} />; break;
    case "faltenhet": form = <circle r={9} fill={fyll} stroke="#0B1F3A" strokeWidth={2} />; break;
    default: form = <rect x={-10} y={-8} width={20} height={16} rx={7} fill={fyll} stroke="#0B1F3A" strokeWidth={2} />;
  }
  return (
    <g transform={"translate(" + x + "," + y + ")"} className="nodsym">
      {vald && <circle r={20} fill="none" stroke="#F7C922" strokeWidth={2.5} strokeDasharray="4 3" />}
      {sparrad && <circle r={16} fill="none" stroke="#FF5D5D" strokeWidth={2} strokeDasharray="2 3" />}
      {form}
      {n.repeterar && !dod && <circle cx={10} cy={-10} r={4} fill="#0B1F3A" stroke="#F7C922" strokeWidth={1.5}><title>Repeater</title></circle>}
      {dod && <path d="M-9,-9 L9,9 M9,-9 L-9,9" stroke="#FF5D5D" strokeWidth={3.5} />}
      <text y={n.typ === "trygghetspunkt" ? 26 : 25} textAnchor="middle" className="nodkod">{n.kod}</text>
    </g>
  );
}

export function Karta({ st, lage, vald, valj, markVag }: { st: Store; lage: "lage" | "nat"; vald?: string; valj?: (id: string) => void; markVag?: { fran: string; vag: string[]; till: string } }) {
  const s = st.s.net;
  const noder = s.noder;
  const byId = new Map(noder.map((n) => [n.id, n]));
  const lankar = allaLankar(s);
  const grupper = new Map<string, Lank[]>();
  for (const l of lankar) { const k = lankNyckel(l.a, l.b); const a = grupper.get(k) ?? []; a.push(l); grupper.set(k, a); }
  const t = s.simMs;
  const ov = st.net.overforingar.filter((o) => o.start <= t + 1 && o.slut + 900 >= t);
  const ptA = (a: NetNode) => (a.fjarranKm ? { x: a.x * S, y: a.y * S } : pos(a));
  const offs = (a: NetNode, b: NetNode, i: number, n: number) => {
    const p = ptA(a), q = ptA(b); const dx = q.x - p.x, dy = q.y - p.y; const L = Math.hypot(dx, dy) || 1;
    const o = (i - (n - 1) / 2) * 3.2; return { x1: p.x - (dy / L) * o, y1: p.y + (dx / L) * o, x2: q.x - (dy / L) * o, y2: q.y + (dx / L) * o };
  };
  const vagPts = markVag ? [markVag.fran, ...markVag.vag, markVag.till].map((id) => byId.get(id)).filter(Boolean) as NetNode[] : [];
  return (
    <svg className="karta" viewBox={"0 0 " + W + " " + H} role="img" aria-label="Schematisk karta över Exempelkommun">
      <defs>
        <pattern id="rutnat" width={5 * S} height={5 * S} patternUnits="userSpaceOnUse"><path d={"M " + 5 * S + " 0 L 0 0 0 " + 5 * S} fill="none" stroke="#1A3355" strokeWidth={1} /></pattern>
        <filter id="glod"><feGaussianBlur stdDeviation="2.2" /></filter>
      </defs>
      <rect width={W} height={H} fill="#0C1E36" />
      <rect width={W} height={H} fill="url(#rutnat)" />
      {/* hav i öster */}
      <path d={"M " + 41 * S + " 0 C " + 39 * S + " " + 6 * S + ", " + 42.5 * S + " " + 12 * S + ", " + 40 * S + " " + 18 * S + " S " + 41 * S + " " + 27 * S + ", " + 42 * S + " " + H + " L " + W + " " + H + " L " + W + " 0 Z"} fill="#0A2A4A" />
      {/* sjö och å */}
      <ellipse cx={9 * S} cy={21.5 * S} rx={3.2 * S} ry={1.7 * S} fill="#0F3B63" />
      <text x={9 * S} y={21.7 * S} textAnchor="middle" className="ort sjo">Lillsjön</text>
      <path d={"M " + 12 * S + " " + 21.5 * S + " C " + 17 * S + " " + 20 * S + ", " + 22 * S + " " + 18 * S + ", " + 27 * S + " " + 21 * S + " S " + 35 * S + " " + 27 * S + ", " + 41 * S + " " + 26 * S} fill="none" stroke="#0F3B63" strokeWidth={5} />
      {/* vägar */}
      <g stroke="#28456B" strokeWidth={3} fill="none" strokeLinecap="round">
        <path d={"M " + 20 * S + " " + 15 * S + " L " + 12 * S + " " + 9 * S + " L " + 8 * S + " " + 4 * S} />
        <path d={"M " + 20 * S + " " + 15 * S + " L " + 34 * S + " " + 8 * S} />
        <path d={"M " + 20 * S + " " + 15 * S + " L " + 24 * S + " " + 22.5 * S + " L " + 36 * S + " " + 24 * S} />
        <path d={"M " + 20 * S + " " + 15 * S + " L " + 16 * S + " " + 18.5 * S + " L " + 7 * S + " " + 25 * S} />
        <path d={"M " + 12 * S + " " + 9 * S + " L " + 1.5 * S + " " + 11 * S} strokeDasharray="6 5" />
      </g>
      {ORTER.map(([n, x, y]) => <text key={n} x={x * S} y={y * S} textAnchor="middle" className="ort">{n}</text>)}
      {/* länkar */}
      <g className={lage === "nat" ? "lankar" : "lankar svaga"}>
        {[...grupper.entries()].map(([k, ls]) => ls.map((l, i) => {
          const a = byId.get(l.a)!, b = byId.get(l.b)!; const c = offs(a, b, i, ls.length);
          return <line key={k + l.barare} {...c} stroke={BEARERS[l.barare].farg} strokeOpacity={lage === "nat" ? 0.25 + 0.6 * l.kval : 0.18} strokeWidth={lage === "nat" ? 2 : 1.2} strokeDasharray={BEARERS[l.barare].hf ? "7 5" : l.barare === "IP" ? "2 4" : undefined}><title>{a.kod + "–" + b.kod + " · " + BEARERS[l.barare].namn + " · " + l.km.toFixed(1) + " km · kvalitet " + Math.round(l.kval * 100) + " %"}</title></line>;
        }))}
      </g>
      {/* spärrade länkar */}
      {s.fel.sparradeLankar.map((k) => { const [a, b] = k.split("|").map((x) => byId.get(x)); if (!a || !b) return null; const p = ptA(a), q = ptA(b); return <g key={k}><line x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke="#FF5D5D" strokeWidth={2} strokeDasharray="3 6" /><text x={(p.x + q.x) / 2} y={(p.y + q.y) / 2} className="sparrx" textAnchor="middle">⊘</text></g>; })}
      {/* markerad väg */}
      {vagPts.length > 1 && <polyline points={vagPts.map((n) => { const p = ptA(n); return p.x + "," + p.y; }).join(" ")} fill="none" stroke="#F7C922" strokeWidth={7} strokeOpacity={0.35} strokeLinejoin="round" />}
      {/* LST-pil */}
      <text x={W - 8} y={14} textAnchor="end" className="ort fjarran">→ Länsstyrelsen ca 120 km (endast IP/HF)</text>
      {/* pågående sändningar */}
      <g>
        {ov.map((o) => {
          const a = byId.get(o.fran), b = byId.get(o.till); if (!a || !b) return null;
          const p = ptA(a), q = ptA(b);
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
      {/* noder */}
      {noder.map((n) => (
        <g key={n.id} onClick={() => valj?.(n.id)} style={{ cursor: valj ? "pointer" : undefined }}>
          <title>{n.namn + (n.igang ? "" : " (UTSLAGEN)") + (n.repeterar ? " · repeater" : " · klient")}</title>
          <Symbol n={n} vald={vald === n.id} sparrad={s.fel.sparradeNoder.includes(n.id)} />
          {lage === "lage" && <LageEtikett st={st} n={n} />}
        </g>
      ))}
      {/* skala */}
      <g transform={"translate(16," + (H - 18) + ")"}>
        <line x1={0} y1={0} x2={5 * S} y2={0} stroke="#A9BDD8" strokeWidth={2} /><line x1={0} y1={-4} x2={0} y2={4} stroke="#A9BDD8" /><line x1={5 * S} y1={-4} x2={5 * S} y2={4} stroke="#A9BDD8" />
        <text x={5 * S + 6} y={4} className="ort">5 km</text>
      </g>
      <g transform={"translate(" + (W - 70) + "," + (H - 46) + ")"}><path d="M0,-14 L6,4 L0,0 L-6,4 Z" fill="#A9BDD8" /><text y={18} textAnchor="middle" className="ort">N</text></g>
    </svg>
  );
}

function LageEtikett({ st, n }: { st: Store; n: NetNode }) {
  const tp = st.s.tp.find((t) => t.nodId === n.id && n.typ === "trygghetspunkt");
  const { x, y } = pos(n);
  if (tp) {
    const farg = tp.oppen === "öppen" ? "#3FD18A" : tp.oppen === "förberedd" ? "#F7C922" : "#7F93AE";
    return <g transform={"translate(" + (x + 14) + "," + (y - 18) + ")"}><rect width={92} height={30} rx={5} fill="#0B1F3A" stroke={farg} opacity={0.92} /><text x={6} y={12} className="etik">{tp.oppen.toUpperCase()} · {tp.besokare}/{tp.kapacitet}</text><text x={6} y={25} className="etik mute">{tp.reservkraft ? "⚡ " + tp.brandstimmar + " h" : "⚡ saknas"}</text></g>;
  }
  const ev = st.s.resurser.filter((r) => r.nodId === n.id && r.kategori === "reservkraft" && r.status === "insatt");
  if (ev.length && n.typ !== "kommunhus") { const min = Math.min(...ev.map((r) => r.brandstimmar ?? 0)); return <g transform={"translate(" + (x + 14) + "," + (y - 8) + ")"}><rect width={56} height={17} rx={4} fill="#0B1F3A" stroke={min < 12 ? "#FF5D5D" : "#1F3A5F"} /><text x={5} y={12} className="etik">⚡ {min} h</text></g>; }
  return null;
}

export function Legend({ lage }: { lage: "lage" | "nat" }) {
  return (
    <div className="legend">
      <span><i className="lg kh" />Kommunhus</span><span><i className="lg tp" />Trygghetspunkt</span><span><i className="lg fro" />FRO-station</span><span><i className="lg rep" />Repeater/mast</span><span><i className="lg fe" />Fältenhet</span><span><i className="lg vv" />Vatten/värme</span>
      {lage === "nat" && (["IP", "LORA", "PKT1200", "PKT9600", "VARAHF", "VARAFM"] as BearerId[]).map((b) => <span key={b}><i className="lgl" style={{ background: BEARERS[b].farg }} />{BEARERS[b].kort}</span>)}
    </div>
  );
}
