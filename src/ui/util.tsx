import React from "react";
import type { MsgStatus } from "../net";

export const p2 = (n: number) => String(n).padStart(2, "0");
export function klocka(epoch: number) { const d = new Date(epoch); return p2(d.getHours()) + ":" + p2(d.getMinutes()) + ":" + p2(d.getSeconds()); }
export function datumKlocka(epoch: number) { const d = new Date(epoch); return d.toLocaleDateString("sv-SE", { day: "numeric", month: "short" }) + " " + klocka(epoch); }
export function sek(ms: number) { return ms < 1000 ? Math.round(ms) + " ms" : (ms / 1000).toFixed(ms < 10000 ? 1 : 0).replace(".", ",") + " s"; }

const STATUSFARG: Record<string, string> = { "köad": "grå", "sänds": "gul", "levererad": "bla", "kvitterad": "gron", "misslyckad": "rod", skapad: "grå", skickad: "gul", mottagen: "bla", "påbörjad": "orange", klar: "gron" };
export function Chip({ s, children }: { s?: MsgStatus | string; children?: React.ReactNode }) { return <span className={"chip " + (STATUSFARG[s ?? ""] ?? "grå")}>{children ?? s}</span>; }

export function Panel({ titel, children, extra, className }: { titel: string; children: React.ReactNode; extra?: React.ReactNode; className?: string }) {
  return <section className={"panel " + (className ?? "")}><header><h2>{titel}</h2>{extra}</header><div className="panelkropp">{children}</div></section>;
}

export function ladda(namn: string, innehall: string, typ = "text/plain") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([innehall], { type: typ + ";charset=utf-8" }));
  a.download = namn; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
