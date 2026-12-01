import { AlertTriangle } from "lucide-react";

import { Mark } from "../../ui/Logo.js";
import { formatUnits6 } from "./epochStats.js";
import { coverText, geometry, percentFloor, shortBy, type AssetLine } from "./loadLine.js";

const amt = (v: bigint, asset: string) => `${formatUnits6(v)} ${asset}`;

/**
 * Key visual A for one asset: a 0-based track as long as the larger amount. The water is what customers are owed;
 * the Plimsoll mark stands at what the reserves hold. Water past the mark is the overload, hatched in red.
 */
export function LoadLineBar({ line, compact = false, example = false }: { line: AssetLine; compact?: boolean; example?: boolean }) {
  const g = geometry(line.held, line.owed);
  const short = shortBy(line.held, line.owed);
  const water = Math.min(g.waterPct, g.linePct);
  const h = compact ? "h-5" : "h-8";
  return (
    <div className={compact ? "" : "py-1"}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="text-[15px] font-extrabold">{line.asset}</span>
        <span className={`mono text-[13px] ${short !== null ? "font-semibold text-bad" : "text-muted"}`}>
          {short !== null ? (
            <span className="inline-flex items-center gap-1"><AlertTriangle size={14} aria-hidden /> short by {amt(short, line.asset)} · covered {percentFloor(line.ratioBps)}</span>
          ) : (
            coverText(line)
          )}
        </span>
      </div>
      {/* the track leaves room on the right so the mark never pushes the page sideways */}
      <div className="relative mt-1.5 pr-2 pt-4" aria-hidden>
        <div className={`relative ${h} border-1.5 border-muted ${g.empty ? "border-dashed bg-white" : "bg-track"}`}>
          {!g.empty && water > 0 && <div className={`absolute inset-y-0 left-0 grow-x ${example ? "hatch-example" : "bg-water"}`} style={{ width: `${water}%` }} />}
          {g.overload && <div className="hatch-bad absolute inset-y-0 grow-x" style={{ left: `${g.linePct}%`, width: `${g.waterPct - g.linePct}%` }} />}
          {!g.empty && (
            <div className="absolute -bottom-1 -top-1 w-[3px] -translate-x-1/2 bg-ink halo" style={{ left: `${g.linePct}%` }}>
              <span className="absolute -top-[18px] left-1/2 -translate-x-1/2 rounded-full bg-white text-ink"><Mark size={16} /></span>
            </div>
          )}
        </div>
      </div>
      <dl className={`mono mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 text-[13px] ${compact ? "" : "sm:text-[14px]"}`}>
        <div className="flex gap-1.5"><dt className="inline-flex items-center gap-1 text-muted"><span aria-hidden className={`inline-block h-2.5 w-2.5 ${example ? "hatch-example" : "bg-water"}`} />owed</dt><dd className="font-semibold">{line.owed === 0n ? "nothing" : amt(line.owed, line.asset)}</dd></div>
        <div className="flex gap-1.5"><dt className="inline-flex items-center gap-1 text-muted"><span aria-hidden className="inline-block h-3 w-[3px] bg-ink" />held</dt><dd className="font-semibold">{amt(line.held, line.asset)}</dd></div>
      </dl>
    </div>
  );
}

/** "Show as table": every figure behind the bars, in base units, with where it comes from. */
export function LoadLineTable({ lines }: { lines: AssetLine[] }) {
  return (
    <details className="group mt-3 text-[14px]">
      <summary className="link cursor-pointer list-none">Show as table</summary>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[520px] border-collapse text-left">
          <thead className="label">
            <tr><th className="py-1.5 pr-3">Asset</th><th className="pr-3">Held (read on chain)</th><th className="pr-3">Owed (signed by the auditor)</th><th className="pr-3">Covered</th><th>Quantum-protected</th></tr>
          </thead>
          <tbody className="mono">
            {lines.map((l) => (
              <tr key={l.asset} className="border-t border-line align-top">
                <th scope="row" className="py-2 pr-3 font-sans font-bold">{l.asset}</th>
                <td className="pr-3">{amt(l.held, l.asset)}<br /><span className="text-[12px] text-muted">{l.held.toString()} base units</span></td>
                <td className="pr-3">{l.owed === 0n ? "nothing owed" : amt(l.owed, l.asset)}<br /><span className="text-[12px] text-muted">{l.owed.toString()} base units</span></td>
                <td className="pr-3">{l.owed === 0n ? "—" : percentFloor(l.ratioBps)}<br /><span className="text-[12px] text-muted">contract: {l.ratioBps.toString()} bps{l.owed === 0n ? " (by rule)" : ""}</span></td>
                <td>{l.held === 0n ? "—" : percentFloor(l.shareBps)}<br /><span className="text-[12px] text-muted">{l.shareBps.toString()} bps</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/** Key visual E: how much of each asset's reserves sits behind a proven post-quantum key. 100% is expected. */
export function ShareBar({ lines }: { lines: AssetLine[] }) {
  return (
    <div className="space-y-2">
      {lines.map((l) => {
        const pct = Number(l.shareBps) / 100;
        const low = l.held > 0n && l.shareBps < 10_000n;
        return (
          <div key={l.asset} className="grid grid-cols-[3rem_1fr_auto] items-center gap-3 text-[13px]">
            <span className="font-bold">{l.asset}</span>
            <span aria-hidden className="relative h-2.5 border border-muted bg-white">
              {l.held > 0n && <span className={`absolute inset-y-0 left-0 ${low ? "bg-warn" : "bg-ok"}`} style={{ width: `${Math.min(pct, 100)}%` }} />}
            </span>
            <span className={`mono font-semibold ${low ? "text-warn" : ""}`}>{l.held === 0n ? "—" : percentFloor(l.shareBps)}</span>
          </div>
        );
      })}
    </div>
  );
}

export function shareSentence(lines: AssetLine[]): string {
  const held = lines.filter((l) => l.held > 0n);
  if (held.length === 0) return "No reserves are held yet.";
  const low = held.filter((l) => l.shareBps < 10_000n);
  if (low.length === 0) return `All ${held.map((l) => l.asset).join(" and ")} reserves are held by accounts with proven post-quantum keys.`;
  return low.map((l) => `Only ${percentFloor(l.shareBps)} of ${l.asset} reserves were held by accounts with proven post-quantum keys; the rest sat in accounts whose key isn't proven.`).join(" ");
}
