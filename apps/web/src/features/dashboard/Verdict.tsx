import { ArrowRight, Clock, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";

import { plimsollAddress } from "../../chain/generated/contracts.js";
import { explorerAddress, OutLink, short } from "../../ui/Explorer.js";
import { Status } from "../../ui/Status.js";
import { COULD_NOT_CHECK } from "../../ui/refusals.js";
import { ageSeconds, formatAge, isStale, shortfalls, type EpochView } from "./epochStats.js";
import { LoadLineBar, LoadLineTable, ShareBar, shareSentence } from "./LoadLineBar.js";
import { assetLines, epochSentence, formatUtc, type AssetLine } from "./loadLine.js";

export function verdictKind(e: EpochView) {
  const short = shortfalls(e);
  return e.solvent && short.length === 0 ? { kind: "good" as const, word: "Solvent" } : { kind: "bad" as const, word: short.length ? `Shortfall in ${short.join(" and ")}` : "Shortfall" };
}

/** "Published 1 Dec 2026, 12:41 UTC · 3 hours ago", with the visitor's local time on hover. */
export function Published({ e, now = Date.now() }: { e: EpochView; now?: number }) {
  return (
    <p className="flex flex-wrap items-center gap-x-1.5 text-[14px] text-muted">
      <Clock size={14} aria-hidden />
      <time dateTime={e.publishedAt.toISOString()} title={e.publishedAt.toLocaleString()}>Published {formatUtc(e.publishedAt)}</time>
      <span aria-hidden>·</span>
      <span className="font-semibold text-ink">{formatAge(ageSeconds(e, now))} ago</span>
    </p>
  );
}

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`card shadow-press p-5 sm:p-6 ${className}`}>{children}</section>;
}

/** The verdict card: one epoch's verdict, age, load-line bars, sources and quantum-protected share. */
export function VerdictCard({ e, exchangeId, auditor, latest, compact = false }: { e: EpochView; exchangeId: string; auditor: string; latest: bigint; compact?: boolean }) {
  const v = verdictKind(e);
  const lines = assetLines(e);
  const now = Date.now();
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="label">{exchangeId} · live on QoreChain testnet</p>
          <h2 className="mt-1 text-[24px] font-extrabold tracking-tightish">Epoch {e.epoch.toString()}</h2>
        </div>
        <span className="fade-in"><Status kind={v.kind} size="lg">{v.word}</Status></span>
      </div>
      <div className="mt-1"><Published e={e} now={now} /></div>
      {e.epoch < latest && (
        <p className="mt-3 rounded-[12px] bg-warn-tint px-3 py-2 text-[14px] text-warn">
          You're looking at epoch {e.epoch.toString()}. <Link className="font-bold underline" to="/dashboard">The latest is epoch {latest.toString()} →</Link>
        </p>
      )}
      {e.epoch === latest && isStale(e, now) && (
        <p className="mt-3 rounded-[12px] bg-warn-tint px-3 py-2 text-[14px] text-warn">
          This is the latest epoch, but it was published {formatAge(ageSeconds(e, now))} ago. Reserves may have changed since, so treat it as out of date until a new epoch is published.
        </p>
      )}
      <figure role="img" aria-label={epochSentence(e)} className="mt-4 space-y-4">
        {lines.map((l) => <LoadLineBar key={l.asset} line={l} compact={compact} />)}
        {!compact && <figcaption className="text-[14px] leading-6 text-muted" aria-hidden>{epochSentence(e)}</figcaption>}
      </figure>
      {!compact && <LoadLineTable lines={lines} />}
      <ul className="mt-4 space-y-1 border-t border-line pt-3 text-[13px] leading-5 text-muted">
        <li><b className="text-ink">Held:</b> read on chain by the contract when the epoch was published.</li>
        <li><b className="text-ink">Owed:</b> the customer total signed by auditor <OutLink href={explorerAddress(auditor)}><span className="mono">{short(auditor)}</span></OutLink></li>
        {e.disputes > 0n && <li><b className="text-ink">{e.disputes.toString()} dispute{e.disputes === 1n ? "" : "s"}</b> filed for this epoch: a customer's signed claim, a signal to look closer, not proof.</li>}
      </ul>
      <div className="mt-3 border-t border-line pt-3">
        <p className="mb-2 text-[13px] font-bold">Quantum-protected reserves</p>
        <ShareBar lines={lines} />
        <p className="mt-2 text-[13px] text-muted">{shareSentence(lines)}</p>
      </div>
      {compact && <Link to="/dashboard" className="link mt-4 inline-flex items-center gap-1">See the full dashboard <ArrowRight size={16} aria-hidden /></Link>}
    </Card>
  );
}

export function VerdictLoading() {
  return (
    <Card className="min-h-[280px]">
      <p role="status" className="fade-in flex items-center gap-2 text-[15px] text-muted [animation-delay:200ms]"><Clock size={16} aria-hidden /> Reading the latest epoch from QoreChain testnet…</p>
      <div aria-hidden className="mt-6 space-y-6">
        {[0, 1].map((i) => <div key={i} className="h-6 border-1.5 border-line bg-soft" />)}
      </div>
    </Card>
  );
}

/** The testnet didn't answer: never shown as zero, empty or solvent. */
export function VerdictError({ retry }: { retry: () => void }) {
  return (
    <Card>
      <Status kind="checking">Couldn't check</Status>
      <p className="mt-3 text-[16px] leading-7" role="alert">{COULD_NOT_CHECK}</p>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <button type="button" className="btn-dark" onClick={retry}><RefreshCw size={16} aria-hidden /> Try again</button>
        {plimsollAddress && <OutLink href={explorerAddress(plimsollAddress)}>View the contract on the explorer</OutLink>}
      </div>
    </Card>
  );
}

export function VerdictNoEpoch({ reserves }: { reserves: number }) {
  return (
    <Card>
      <Status kind="checking">No epoch yet</Status>
      <p className="mt-3 text-[16px] leading-7">No epoch has been published yet. The first epoch appears here once the auditor signs it and the publisher bot submits it.</p>
      <p className="mt-2 text-[14px] text-muted">{reserves} of 20 reserve accounts registered.</p>
    </Card>
  );
}

const EXAMPLE: AssetLine[] = [
  { asset: "QOR", held: 2_000_000n, owed: 600_000n, ratioBps: 33_333n, shareBps: 10_000n },
  { asset: "fUSD", held: 1_000_000_000n, owed: 750_000_000n, ratioBps: 13_333n, shareBps: 10_000n },
];

/** Shown only when the contract isn't deployed: teaches what will appear, never passes for data. */
export function VerdictExample() {
  return (
    <Card>
      <Status kind="checking">Example figures, not live data</Status>
      <p className="mt-3 text-[16px] leading-7">Plimsoll isn't deployed on QoreChain testnet yet.</p>
      <div className="mt-4 space-y-4">{EXAMPLE.map((l) => <LoadLineBar key={l.asset} line={l} example />)}</div>
    </Card>
  );
}
