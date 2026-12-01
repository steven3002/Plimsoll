import { Link } from "react-router-dom";

import { ageSeconds, formatAge, type EpochView } from "./epochStats.js";
import { formatUtc } from "./loadLine.js";
import { verdictKind } from "./Verdict.js";

/** "3 epochs · 1 shortfall · 1 with disputes · last published 3 hours ago". No "late" or "missed": the contract keeps no schedule. */
export function stripCaption(epochs: EpochView[], total: bigint, now: number): string {
  const shortfalls = epochs.filter((e) => verdictKind(e).kind === "bad").length;
  const disputed = epochs.filter((e) => e.disputes > 0n).length;
  const latest = epochs.reduce<EpochView | undefined>((a, e) => (!a || e.epoch > a.epoch ? e : a), undefined);
  const shown = BigInt(epochs.length) < total ? ` (latest ${epochs.length} shown)` : "";
  const parts = [`${total} epoch${total === 1n ? "" : "s"}${shown}`, `${shortfalls} shortfall${shortfalls === 1 ? "" : "s"}`, `${disputed} with disputes`];
  if (latest) parts.push(`last published ${formatAge(ageSeconds(latest, now))} ago`);
  return parts.join(" · ");
}

/** Visual C: one mark per epoch, oldest left. Tall solid = solvent; short hatched with "!" = shortfall; a dot = disputes filed. */
export function EpochStrip({ epochs, total, selected, linkBase = "/epochs" }: { epochs: EpochView[]; total: bigint; selected?: bigint; linkBase?: string }) {
  const ordered = [...epochs].sort((a, b) => (a.epoch < b.epoch ? -1 : 1));
  return (
    <div>
      <ol className="flex min-h-[56px] flex-wrap items-end gap-2" aria-label="Every published epoch, oldest first">
        {ordered.map((e) => {
          const v = verdictKind(e);
          const isSel = selected === e.epoch;
          const label = `Epoch ${e.epoch}: ${v.word}, ${e.disputes} dispute${e.disputes === 1n ? "" : "s"}, published ${formatUtc(e.publishedAt)}`;
          return (
            <li key={e.epoch.toString()} className="flex flex-col items-center">
              <Link to={`${linkBase}/${e.epoch}`} aria-label={label} aria-current={isSel ? "true" : undefined} title={label}
                className={`relative flex h-11 w-7 items-end justify-center rounded-[6px] ${isSel ? "outline outline-2 outline-offset-2 outline-ink" : ""}`}>
                {e.disputes > 0n && <span aria-hidden className="absolute -top-1 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-ink" />}
                {v.kind === "good"
                  ? <span aria-hidden className="block h-9 w-3 rounded-[2px] bg-ok" />
                  : <span aria-hidden className="hatch-bad flex h-6 w-3 items-start justify-center rounded-[2px] border border-bad text-[10px] font-black leading-none text-white">!</span>}
              </Link>
              <span aria-hidden className="mono text-[11px] text-muted">{e.epoch.toString()}</span>
            </li>
          );
        })}
      </ol>
      <p className="mt-2 text-[14px] text-muted">{stripCaption(epochs, total, Date.now())}</p>
    </div>
  );
}
