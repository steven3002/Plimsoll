import { ArrowRight } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import type { Address } from "viem";

import { AddressFull } from "../../ui/AddressFull.js";
import { Notice } from "../../ui/Notice.js";
import { Proves } from "../../ui/Proves.js";
import { Status } from "../../ui/Status.js";
import { COULD_NOT_CHECK } from "../../ui/refusals.js";
import { declaresNothingOwed, formatFusd, formatQor, liveShortfalls, statusLine, type EpochView } from "./epochStats.js";
import { EpochStrip } from "./EpochStrip.js";
import { formatUtc } from "./loadLine.js";
import { useLiveChecks, type LiveChecks } from "./liveChecks.js";
import { SignatureChain } from "./SignatureChain.js";
import { useEpochs } from "./useEpochs.js";
import { VerdictCard, VerdictError, VerdictLoading, VerdictNoEpoch, verdictKind } from "./Verdict.js";

/** An epoch number from the address bar: digits only, no leading zero, at most 9 digits; anything else is refused. */
export function parseEpochParam(raw: string | undefined): bigint | null | undefined {
  if (raw === undefined) return undefined;
  return /^[1-9][0-9]{0,8}$/.test(raw) ? BigInt(raw) : null;
}

function RightNow({ e, live, loading, failed, pinned }: { e: EpochView; live?: LiveChecks; loading: boolean; failed: boolean; pinned: string }) {
  const keyChanged = live !== undefined && live.auditorKeyHash !== pinned;
  return (
    <section className="panel p-5" aria-labelledby="right-now">
      <h2 id="right-now" className="text-[20px] font-extrabold">Right now</h2>
      <p className="mt-1 text-[14px] text-muted">The reserve accounts' balances as they are now (not part of any epoch), against what epoch {e.epoch.toString()} says customers are owed.</p>
      {failed && <Notice tone="warn">Couldn't read the reserve accounts' balances or the auditor's key just now, so the live check below is missing. {COULD_NOT_CHECK}</Notice>}
      {!failed && !live && <p className="mt-3 text-[14px] text-muted" role="status">{loading ? "Reading the reserve accounts' balances right now…" : ""}</p>}
      {live && (
        <>
          {liveShortfalls(e, live).length > 0
            ? <Notice tone="error">Right now the reserves are below what epoch {e.epoch.toString()} says customers are owed, in {liveShortfalls(e, live).join(" and ")}. Reserves have moved since it was published.</Notice>
            : <Notice tone="ok">Right now the reserves still cover what epoch {e.epoch.toString()} says customers are owed.</Notice>}
          <dl className="mono grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[14px]">
            <dt className="font-sans text-muted">QOR now</dt><dd>{formatQor(live.qor)} <span className="text-muted">(owed: {formatQor(e.liabQor)})</span></dd>
            <dt className="font-sans text-muted">fUSD now</dt><dd>{formatFusd(live.fusd)} <span className="text-muted">(owed: {formatFusd(e.liabFusd)})</span></dd>
          </dl>
        </>
      )}
      {keyChanged && <Notice tone="error">The auditor's post-quantum key is no longer the one pinned when this contract was deployed, so no new epoch can be published here. The latest epoch above will go stale.</Notice>}
    </section>
  );
}

function History({ epochs }: { epochs: EpochView[] }) {
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full min-w-[560px] border-collapse text-left text-[14px]">
        <thead className="label"><tr><th className="py-2 pr-3">Epoch</th><th className="pr-3">Status</th><th className="pr-3">QOR held / owed</th><th className="pr-3">fUSD held / owed</th><th className="pr-3">Disputes</th><th>Published</th></tr></thead>
        <tbody>
          {epochs.map((e) => {
            const v = verdictKind(e);
            return (
              <tr key={e.epoch.toString()} className="border-t border-line align-top">
                <td className="py-2.5 pr-3"><Link className="link" to={`/epochs/${e.epoch}`}>{e.epoch.toString()}</Link></td>
                <td className="pr-3"><Status kind={v.kind}>{v.word}</Status></td>
                <td className="mono pr-3">{formatQor(e.resQor)} / {formatQor(e.liabQor)}</td>
                <td className="mono pr-3">{formatFusd(e.resFusd)} / {formatFusd(e.liabFusd)}</td>
                <td className="mono pr-3">{e.disputes.toString()}</td>
                <td className="mono text-[13px]">{formatUtc(e.publishedAt)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2 text-[13px] text-muted">A dispute is a customer's signed claim that their entry is missing or wrong. Anyone with a registered post-quantum key can file one, so the count is a signal to look closer, not proof.</p>
    </div>
  );
}

export function Dashboard({ contract }: { contract: Address }) {
  const param = parseEpochParam(useParams().epoch);
  const state = useEpochs(contract, param ?? undefined);
  const ready = state.status === "ready" ? state : null;
  const live = useLiveChecks(ready?.head.reserves, ready?.head.fusd, ready?.head.auditor);

  if (param === null) return <EpochProblem text="That isn't an epoch number. Epochs are numbered 1, 2, 3 and so on." />;
  if (state.status === "loading") return <div className="wrap-page"><VerdictLoading /></div>;
  if (state.status === "error") return <div className="wrap-page"><VerdictError retry={state.retry} /></div>;
  const { head, epochs } = state;
  if (param !== undefined && param > head.count) return <EpochProblem text={`Epoch ${param} hasn't been published yet. The latest is epoch ${head.count}.`} />;
  const latest = epochs[0];
  const shown = param !== undefined ? epochs.find((e) => e.epoch === param) : latest;
  const history = epochs.filter((e) => e.epoch > head.count - 10n);

  return (
    <div className="wrap-page space-y-10">
      <header>
        <p className="eyebrow">Proof of reserves</p>
        <h1 className="h-page mt-3">{head.exchangeId}</h1>
        <p className="mt-3 max-w-[68ch] text-[17px] leading-7 text-muted">
          {latest ? `As of epoch ${latest.epoch} (${formatUtc(latest.publishedAt)}): ${statusLine(latest).replace(/^Epoch \d+: /, "")}` : "No epoch has been published yet."}
        </p>
      </header>
      {!shown ? <VerdictNoEpoch reserves={head.reserves.length} /> : (
        <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          <div className="space-y-4">
            <VerdictCard e={shown} exchangeId={head.exchangeId} auditor={head.auditor} latest={head.count} />
            {declaresNothingOwed(shown) && <Notice tone="warn">This epoch declares that customers are owed nothing, so it says little about the reserves.</Notice>}
          </div>
          <div className="space-y-4">
            {latest && <RightNow e={latest} live={live.data} loading={live.isLoading} failed={live.isError} pinned={head.pinned} />}
            <Link to="/check" className="btn-primary w-full">Check your balance <ArrowRight size={18} aria-hidden /></Link>
          </div>
        </div>
      )}
      {epochs.length > 0 && (
        <section aria-labelledby="every-epoch">
          <h2 id="every-epoch" className="h-section">Every epoch</h2>
          <div className="mt-4"><EpochStrip epochs={history} total={head.count} selected={shown?.epoch} /></div>
          <History epochs={history} />
        </section>
      )}
      <section aria-labelledby="who-signs">
        <h2 id="who-signs" className="h-section">Who signs</h2>
        <div className="mt-4"><SignatureChain reserves={head.reserves.length} auditor={head.auditor} pinnedKeyHash={head.pinned} publisher={head.publisher} contract={contract} /></div>
      </section>
      <section aria-labelledby="reserve-accounts">
        <h2 id="reserve-accounts" className="h-section">Reserve accounts ({head.reserves.length} of 20)</h2>
        <ul className="mt-4 grid gap-3 md:grid-cols-2">
          {head.reserves.map((r) => <li key={r} className="rounded-[18px] border-1.5 border-line p-4"><AddressFull address={r} link /></li>)}
        </ul>
      </section>
      <section aria-labelledby="proves"><h2 id="proves" className="h-section mb-4">What this proves</h2><Proves /></section>
    </div>
  );
}

function EpochProblem({ text }: { text: string }) {
  return (
    <div className="wrap-page max-w-[720px] py-6">
      <h1 className="h-page">No such epoch</h1>
      <p className="mt-3 text-[17px] leading-7">{text}</p>
      <Link to="/dashboard" className="btn-primary mt-6">Go to the dashboard</Link>
    </div>
  );
}
