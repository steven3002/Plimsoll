import { ArrowRight, FileCheck, KeyRound, Landmark, ScanSearch, Timer } from "lucide-react";
import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import type { Address } from "viem";

import { plimsollAddress } from "../../chain/generated/contracts.js";
import { Proves } from "../../ui/Proves.js";
import { ageSeconds, formatAge } from "../dashboard/epochStats.js";
import { EpochStrip } from "../dashboard/EpochStrip.js";
import { ShareBar, shareSentence } from "../dashboard/LoadLineBar.js";
import { assetLines } from "../dashboard/loadLine.js";
import { SignatureChain } from "../dashboard/SignatureChain.js";
import { useEpochs, type EpochsState } from "../dashboard/useEpochs.js";
import { VerdictCard, VerdictError, VerdictExample, VerdictLoading, VerdictNoEpoch } from "../dashboard/Verdict.js";

function Hero({ state }: { state: EpochsState | null }) {
  // On phones the live verdict sits right under the headline, so it is inside the first screen.
  return (
    <section className="wrap-page grid items-start gap-x-12 gap-y-6 pt-4 sm:pt-12 lg:grid-cols-[1.15fr_1fr]">
      <div className="lg:col-start-1 lg:row-start-1">
        <p className="eyebrow hidden sm:inline-flex">Proof of reserves · QoreChain testnet</p>
        <h1 className="h-display max-w-[14ch] text-balance sm:mt-5">Proof of reserves that a quantum computer can't fake, and that every customer can check.</h1>
      </div>
      <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">{verdict(state, true)}</div>
      <div className="lg:col-start-1 lg:row-start-2">
        <p className="max-w-[52ch] text-[17px] leading-7 text-muted sm:text-[18px] sm:leading-8">
          Plimsoll reads an exchange's reserves on chain, compares them with what it owes customers, and lets every customer prove their own balance is counted.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
          <Link to="/check?sample=1" className="btn-primary">Check a sample customer <ArrowRight size={18} aria-hidden /></Link>
          <Link to="/check" className="link inline-flex min-h-[44px] items-center justify-center gap-1">Open your own proof file <ArrowRight size={16} aria-hidden /></Link>
        </div>
        <p className="mt-3 text-center text-[14px] text-muted sm:text-left">No wallet needed. Nothing is uploaded.</p>
      </div>
    </section>
  );
}

function verdict(state: EpochsState | null, compact: boolean) {
  if (!state) return <VerdictExample />;
  if (state.status === "loading") return <VerdictLoading />;
  if (state.status === "error") return <VerdictError retry={state.retry} />;
  const latest = state.epochs[0];
  if (!latest) return <VerdictNoEpoch reserves={state.head.reserves.length} />;
  return <VerdictCard e={latest} exchangeId={state.head.exchangeId} auditor={state.head.auditor} latest={state.head.count} compact={compact} />;
}

function Facets({ state }: { state: EpochsState | null }) {
  const latest = state?.status === "ready" ? state.epochs[0] : undefined;
  const facets = [
    { Icon: FileCheck, title: "Who checked", body: "A named auditor, whose post-quantum key is pinned in the contract." },
    { Icon: ScanSearch, title: "How you verify", body: "A Merkle-sum proof of your own entry, checked in your browser." },
    { Icon: KeyRound, title: "Liabilities", body: "Customer totals per asset, signed by the auditor every epoch." },
    { Icon: Landmark, title: "Assets", body: "QOR and the fUSD token, read on QoreChain by the contract." },
    { Icon: Timer, title: "Frequency", body: latest ? `Each epoch; the latest was published ${formatAge(ageSeconds(latest, Date.now()))} ago. No fixed schedule.` : "Each epoch, whenever the auditor signs one. No fixed schedule." },
  ];
  return (
    <section aria-label="Five facts about this proof" className="wrap-page mt-16">
      <ul className="grid grid-cols-1 gap-3 rounded-[24px] bg-ink p-3 sm:grid-cols-2 lg:grid-cols-5">
        {facets.map((f) => (
          <li key={f.title} className="rounded-[18px] bg-ink-2 p-4 text-white">
            <f.Icon size={20} aria-hidden className="text-lime" />
            <h2 className="mt-3 text-[13px] font-bold uppercase tracking-[0.08em] text-lime">{f.title}</h2>
            <p className="mt-1 text-[15px] leading-6">{f.body}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function HowItWorks({ state, contract }: { state: EpochsState | null; contract: Address | null }) {
  const head = state?.status === "ready" ? state.head : undefined;
  return (
    <section id="how-it-works" aria-labelledby="how-title" className="wrap-page mt-20 scroll-mt-6">
      <p className="eyebrow">How it works</p>
      <h2 id="how-title" className="h-section mt-4 max-w-[24ch]">A load line for exchanges.</h2>
      <p className="mt-4 max-w-[64ch] text-[17px] leading-7 text-muted">
        A ship's Plimsoll line marks how low it may sit in the water. Plimsoll draws the same line for an exchange: what customers are owed is the water, what the reserves hold is the mark, and the water must stay below it.
      </p>
      <div className="mt-8">
        <SignatureChain reserves={head?.reserves.length} auditor={head?.auditor} pinnedKeyHash={head?.pinned} publisher={head?.publisher} contract={contract ?? undefined} />
      </div>
      <div className="mt-6 rounded-[20px] bg-soft p-5">
        <p className="font-bold">Then every customer checks their own line.</p>
        <p className="mono mt-2 flex flex-wrap items-center gap-2 text-[14px]">
          <span className="rounded-full bg-white px-3 py-1">your entry</span><ArrowRight size={14} aria-hidden />
          <span className="rounded-full bg-white px-3 py-1">+ neighbour</span><ArrowRight size={14} aria-hidden />
          <span className="rounded-full bg-white px-3 py-1">+ neighbour</span><ArrowRight size={14} aria-hidden />
          <span className="rounded-full bg-lime px-3 py-1 font-semibold">published total ✓</span>
        </p>
        <p className="mt-2 text-[14px] text-muted">Your browser rebuilds your entry from the proof file and adds each neighbour's total until it reaches the total published on chain.</p>
      </div>
    </section>
  );
}

function WhyQuantum({ state }: { state: EpochsState | null }) {
  const latest = state?.status === "ready" ? state.epochs[0] : undefined;
  return (
    <section aria-labelledby="why-title" className="wrap-page mt-20 grid gap-8 lg:grid-cols-[1.2fr_1fr]">
      <div>
        <p className="eyebrow">Why quantum matters</p>
        <h2 id="why-title" className="h-section mt-4">Records that stay true when classical keys fall.</h2>
        <p className="mt-4 max-w-[60ch] text-[17px] leading-7 text-muted">
          Exchange wallets transact all day, so their public keys are exposed. Attestations signed with classical keys could be forged once those keys fall, and years of solvency records would lose their value. Plimsoll's signatures are ML-DSA-87, checked on chain by QoreChain.
        </p>
      </div>
      <div className="card p-5">
        <p className="font-bold">Quantum-protected reserves{latest ? `, epoch ${latest.epoch}` : ""}</p>
        {latest ? (
          <>
            <div className="mt-3"><ShareBar lines={assetLines(latest)} /></div>
            <p className="mt-3 text-[14px] text-muted">{shareSentence(assetLines(latest))} Read with QoreChain's pqcKeyStatus when the epoch was published.</p>
          </>
        ) : <p className="mt-2 text-[14px] text-muted">The share appears here once an epoch is published.</p>}
      </div>
    </section>
  );
}

function History({ state }: { state: EpochsState | null }) {
  if (state?.status !== "ready" || state.epochs.length === 0) return null;
  return (
    <section aria-labelledby="epochs-title" className="wrap-page mt-20">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="epochs-title" className="h-section">Every epoch so far</h2>
        <Link to="/dashboard" className="link inline-flex items-center gap-1">Open the dashboard <ArrowRight size={16} aria-hidden /></Link>
      </div>
      <div className="mt-5 panel p-5"><EpochStrip epochs={state.epochs} total={state.head.count} /></div>
    </section>
  );
}

function Operators() {
  return (
    <section aria-labelledby="ops-title" className="wrap-page mt-20">
      <h2 id="ops-title" className="h-section">For operators</h2>
      <p className="mt-2 text-muted">These pages sign with QoreX on QoreChain testnet.</p>
      <div className="mt-5 grid gap-3 md:grid-cols-3">
        {[
          { to: "/auditor", title: "Auditor console", body: "Review an epoch's totals beside the live reserves, then sign them." },
          { to: "/reserves", title: "Reserve accounts", body: "See the registered reserves and add one from its signed approval." },
          { to: "/reserves/sign", title: "Sign as a reserve", body: "Prove an account belongs to the exchange. Moves no funds." },
        ].map((o) => (
          <Link key={o.to} to={o.to} className="group rounded-[20px] border-1.5 border-ink p-5 transition-colors hover:bg-soft">
            <span className="flex items-center justify-between font-extrabold">{o.title}<ArrowRight size={18} aria-hidden className="transition-transform group-hover:translate-x-0.5" /></span>
            <span className="mt-2 block text-[15px] text-muted">{o.body}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

function LiveLanding({ contract }: { contract: Address }) {
  const state = useEpochs(contract);
  return <Sections state={state} contract={contract} />;
}

function Sections({ state, contract }: { state: EpochsState | null; contract: Address | null }) {
  const { hash } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);
  return (
    <>
      <Hero state={state} />
      <Facets state={state} />
      <HowItWorks state={state} contract={contract} />
      <section aria-labelledby="proves-title" className="wrap-page mt-20">
        <h2 id="proves-title" className="h-section mb-6">What this proves, and what it doesn't</h2>
        <Proves />
      </section>
      <WhyQuantum state={state} />
      <History state={state} />
      <Operators />
    </>
  );
}

/** `/`: the claim, the live verdict and a one-click check, then the method and its limits. Renders even before deployment. */
export function Landing() {
  return plimsollAddress ? <LiveLanding contract={plimsollAddress} /> : <Sections state={null} contract={null} />;
}
