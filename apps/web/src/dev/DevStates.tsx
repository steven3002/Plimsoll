import { parseProofFile } from "merkle-sum";

import demo from "../../public/demo/demo-alice-epoch-3.json";
import { CrashPage, NotFound } from "../app/Problems.js";
import { InclusionLadder } from "../features/check/InclusionLadder.js";
import { epochView, type EpochTuple } from "../features/dashboard/epochStats.js";
import { EpochStrip } from "../features/dashboard/EpochStrip.js";
import { VerdictCard, VerdictError, VerdictExample, VerdictLoading, VerdictNoEpoch } from "../features/dashboard/Verdict.js";
import { Notice } from "../ui/Notice.js";
import { PAGE_NOTICE_TEXT } from "../ui/pageNotice.js";
import { Status } from "../ui/Status.js";
import { StepBar } from "../ui/StepBar.js";
import { TxSteps } from "../ui/TxSteps.js";

// Made-up figures for the preview only; this file is left out of production builds (see App.tsx).
const R = `0x${"ab".repeat(32)}` as const;
const AUDITOR = "0xd22b2CCcbed549Ac949825FF9E23b4F988563AD6";
const hoursAgo = (h: number) => BigInt(Math.floor(Date.now() / 1000) - h * 3600);
const ep = (n: bigint, t: unknown[], disputes = 0n) => epochView(n, t as unknown as EpochTuple, disputes);
const SOLVENT = ep(5n, [R, 601_000n, 0n, 15_000_000n, 0n, 249_584n, 10_000n, 10_000n, 0n, true, hoursAgo(2)]);
const SHORT = ep(4n, [R, 601_000n, 750_000_000n, 550_000n, 1_000_000_000n, 9_151n, 13_333n, 10_000n, 10_000n, false, hoursAgo(5)], 1n);
const BOTH = ep(3n, [R, 601_000n, 750_000_000n, 0n, 0n, 0n, 0n, 0n, 0n, false, hoursAgo(30)]);
const LOW_SHARE = ep(2n, [R, 601_000n, 750_000_000n, 2_000_000n, 1_000_000_000n, 33_277n, 13_333n, 7_500n, 10_000n, true, hoursAgo(60)]);
const ALMOST = ep(1n, [R, 600_000n, 0n, 599_999n, 0n, 9_999n, 10_000n, 10_000n, 0n, false, hoursAgo(90)]);

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-line pt-6">
      <h2 className="mb-4 text-[20px] font-extrabold">{title}</h2>
      {children}
    </section>
  );
}

/** `/dev/states` (development only): every state of every shared part, side by side. */
export default function DevStates() {
  const proof = parseProofFile(demo);
  const match = { root: "0xbe34b1b95ac2635bbf6e8ebd8f8b759b44b9238660f1b636747d86a669211df3", liabQor: 601_000n, liabFusd: 750_000_000n };
  return (
    <div className="wrap-page space-y-10">
      <header>
        <p className="eyebrow">Development only</p>
        <h1 className="h-page mt-3">Every state (development only)</h1>
        <p className="mt-2 text-muted">Made-up figures, never shown in the built app.</p>
      </header>
      <Block title="Status words">
        <div className="flex flex-wrap gap-3"><Status kind="good">Solvent</Status><Status kind="checking">Checking</Status><Status kind="attention">Needs attention</Status><Status kind="bad">Shortfall in QOR</Status></div>
      </Block>
      <Block title="Notices and page notices">
        <Notice tone="info">{PAGE_NOTICE_TEXT["not-deployed"]}</Notice>
        <Notice tone="warn">{PAGE_NOTICE_TEXT["wrong-network"]}</Notice>
        <Notice tone="warn">{PAGE_NOTICE_TEXT.offline}</Notice>
        <Notice tone="ok">Dispute recorded for epoch 3.</Notice>
        <Notice tone="error">You declined the request in your wallet.</Notice>
      </Block>
      <Block title="Verdict card: loading, couldn't check, no epoch, not deployed">
        <div className="grid gap-6 lg:grid-cols-2"><VerdictLoading /><VerdictError retry={() => undefined} /><VerdictNoEpoch reserves={2} /><VerdictExample /></div>
      </Block>
      <Block title="Verdict card: solvent with nothing owed in fUSD (2,495%), shortfall, both short and stale, older epoch with a low protected share, 99.99% floored">
        <div className="grid gap-6 lg:grid-cols-2">
          <VerdictCard e={SOLVENT} exchangeId="demo-exchange" auditor={AUDITOR} latest={5n} />
          <VerdictCard e={SHORT} exchangeId="demo-exchange" auditor={AUDITOR} latest={4n} compact />
          <VerdictCard e={BOTH} exchangeId="demo-exchange" auditor={AUDITOR} latest={3n} compact />
          <VerdictCard e={LOW_SHARE} exchangeId="demo-exchange" auditor={AUDITOR} latest={5n} compact />
          <VerdictCard e={ALMOST} exchangeId="demo-exchange" auditor={AUDITOR} latest={1n} compact />
        </div>
      </Block>
      <Block title="Epoch strip">
        <EpochStrip epochs={[SOLVENT, SHORT, BOTH, LOW_SHARE, ALMOST]} total={5n} selected={4n} linkBase="/dev/states#" />
      </Block>
      <Block title="Inclusion ladder: match, mismatch, not published">
        <div className="grid gap-6 lg:grid-cols-3">
          <InclusionLadder proof={proof} onChain={match} />
          <InclusionLadder proof={proof} onChain={{ ...match, liabQor: 600_000n }} />
          <InclusionLadder proof={proof} onChain={null} />
        </div>
      </Block>
      <Block title="Steps">
        <StepBar steps={["Open root.json", "Review", "Sign", "Published"]} current={3} />
        <div className="grid gap-6 sm:grid-cols-3"><TxSteps step="signing" /><TxSteps step="waiting" /><TxSteps step="done" /></div>
      </Block>
      <Block title="404 and crash page"><NotFound /><CrashPage /></Block>
    </div>
  );
}
