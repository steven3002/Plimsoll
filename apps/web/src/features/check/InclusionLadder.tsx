import type { Node, ProofFile } from "merkle-sum";
import { Check, CircleX, Clock } from "lucide-react";
import { useEffect, useState } from "react";

import { formatUnits6 } from "../dashboard/epochStats.js";
import { allRungs, climb, leafNode, topChecks, type Rung } from "./ladder.js";

const sums = (qor: bigint, fusd: bigint) => `${formatUnits6(qor)} QOR · ${formatUnits6(fusd)} fUSD`;
const reduced = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Computes the ladder one rung at a time (60 ms apart), so each tick appears only after its own hash is computed. */
function useRungs(proof: ProofFile): Rung[] {
  const [rungs, setRungs] = useState<Rung[]>(() => (reduced() ? allRungs(proof) : []));
  useEffect(() => {
    if (reduced()) {
      setRungs(allRungs(proof));
      return;
    }
    setRungs([]);
    let below = leafNode(proof);
    let level = 0;
    const id = window.setInterval(() => {
      if (level >= proof.path.length) return window.clearInterval(id);
      const r = climb(proof, below, level);
      below = r.running;
      level += 1;
      setRungs((prev) => [...prev, r]);
    }, 60);
    return () => window.clearInterval(id);
  }, [proof]);
  return rungs;
}

function neighbour(r: Rung): string {
  const what = r.kind === "empty" ? "an empty slot" : r.kind === "entry" ? "a neighbouring entry" : "a neighbouring group";
  return `+ ${what} on your ${r.side}`;
}

export type OnChain = { root: string; liabQor: bigint; liabFusd: bigint };

/** Key visual B: your entry at the bottom, one rung per level, the published total on top. */
export function InclusionLadder({ proof, onChain }: { proof: ProofFile; onChain: OnChain | null }) {
  const rungs = useRungs(proof);
  const leaf = leafNode(proof);
  const done = rungs.length === proof.path.length;
  const reached: Node = rungs.at(-1)?.running ?? leaf;
  const checks = done && onChain ? topChecks(reached, onChain) : null;
  const ok = checks ? checks.fingerprint && checks.totals : null;
  const tick = <Check size={16} aria-hidden strokeWidth={3} className="text-ok" />;

  return (
    <div>
      <ol reversed className="relative space-y-2" aria-label={`Your path from your entry to the published total, ${proof.path.length + 2} steps`}>
        <li className={`rounded-[18px] border-1.5 p-4 ${ok === false ? "border-bad bg-bad-tint" : ok ? "border-ok bg-ok-tint" : "border-ink bg-white"}`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="font-extrabold">Published total, epoch {proof.epoch}</span>
            <span className="label">read on chain</span>
          </div>
          {onChain ? <p className="mono mt-1 text-[14px]">{sums(onChain.liabQor, onChain.liabFusd)}</p> : <p className="mt-1 text-[14px] text-muted">Not published.</p>}
          {checks && (
            <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[14px] font-semibold">
              <span className={`inline-flex items-center gap-1 ${checks.totals ? "text-ok" : "text-bad"}`}>{checks.totals ? tick : <CircleX size={16} aria-hidden />} totals {checks.totals ? "match" : "don't match"}</span>
              <span className={`inline-flex items-center gap-1 ${checks.fingerprint ? "text-ok" : "text-bad"}`}>{checks.fingerprint ? tick : <CircleX size={16} aria-hidden />} fingerprint {checks.fingerprint ? "matches" : "doesn't match"}</span>
            </p>
          )}
          {checks && !checks.totals && <p className="mt-1 text-[14px]">Your path reaches <span className="mono">{sums(reached.sumQor, reached.sumFusd)}</span>; the published total is <span className="mono">{sums(onChain!.liabQor, onChain!.liabFusd)}</span>.</p>}
          {onChain && !done && <p className="mt-2 inline-flex items-center gap-1 text-[14px] text-muted"><Clock size={14} aria-hidden /> Climbing…</p>}
        </li>
        {[...proof.path].map((_, i) => proof.path.length - 1 - i).map((level) => {
          const r = rungs[level];
          return (
            <li key={level} className={`ml-3 flex items-start gap-3 border-l-2 border-dashed pl-4 ${r ? "border-ok" : "border-line"}`}>
              <span className="mt-1 inline-flex h-5 w-5 shrink-0 items-center justify-center">{r ? tick : <span className="h-2 w-2 rounded-full bg-line" />}</span>
              <div className="min-w-0 flex-1 text-[14px] leading-6">
                {r ? (
                  <>
                    <span>{neighbour(r)} holding <span className="mono">{sums(r.sibling.sumQor, r.sibling.sumFusd)}</span></span>
                    <span className="block text-muted">running total <span className="mono font-semibold text-ink">{sums(r.running.sumQor, r.running.sumFusd)}</span></span>
                  </>
                ) : <span className="text-muted">Waiting to compute step {level + 1}…</span>}
              </div>
            </li>
          );
        })}
        <li className="ml-3 flex items-start gap-3 border-l-2 border-dashed border-ok pl-4">
          <span className="mt-1 inline-flex h-5 w-5 shrink-0 items-center justify-center">{tick}</span>
          <div className="text-[14px] leading-6">
            <span className="font-bold">Your entry: {proof.accountId}</span> <span className="mono">{sums(leaf.sumQor, leaf.sumFusd)}</span>
            <span className="block text-muted">computed in your browser</span>
          </div>
        </li>
      </ol>
      {done && <p className="mt-3 inline-flex items-center gap-1.5 text-[14px] font-semibold text-ok">{tick} No negative totals on your path: every amount in the file is a whole, non-negative number.</p>}
      <ShowTheMaths proof={proof} rungs={rungs} leaf={leaf} />
    </div>
  );
}

function ShowTheMaths({ proof, rungs, leaf }: { proof: ProofFile; rungs: Rung[]; leaf: Node }) {
  return (
    <details className="mt-3">
      <summary className="link cursor-pointer list-none">Show the maths (hashes)</summary>
      <div className="mt-3 space-y-3 rounded-[18px] bg-ink p-4 text-[13px] text-white">
        <p className="text-ink-soft">Leaf: <span className="mono text-white">keccak256(abi.encode("plimsoll-leaf-v1", epoch, accountId, balanceQor, balanceFusd, salt))</span>. Each step: <span className="mono text-white">keccak256(abi.encode(left.hash, left.sumQor, left.sumFusd, right.hash, right.sumQor, right.sumFusd))</span>. Changing any number changes the fingerprint, so an edited file can't match.</p>
        <div className="overflow-x-auto">
          <table className="mono w-full min-w-[640px] border-collapse text-left text-[12px]">
            <thead className="text-ink-soft"><tr><th className="py-1 pr-3">Step</th><th className="pr-3">Side</th><th className="pr-3">Neighbour hash</th><th className="pr-3">Neighbour sums (base units)</th><th>Running hash</th></tr></thead>
            <tbody>
              <tr className="border-t border-ink-2"><td className="py-1 pr-3">entry</td><td className="pr-3">—</td><td className="pr-3">—</td><td className="pr-3">{proof.balanceQor} / {proof.balanceFusd}</td><td className="break-all">{leaf.hash}</td></tr>
              {rungs.map((r) => (
                <tr key={r.level} className="border-t border-ink-2 align-top">
                  <td className="py-1 pr-3">{r.level + 1}</td><td className="pr-3">{r.side}</td><td className="break-all pr-3">{r.sibling.hash}</td>
                  <td className="pr-3">{r.sibling.sumQor.toString()} / {r.sibling.sumFusd.toString()}</td><td className="break-all">{r.running.hash}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </details>
  );
}
