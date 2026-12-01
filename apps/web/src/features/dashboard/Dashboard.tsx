import type { Address } from "viem";
import { useReadContracts } from "wagmi";

import { CHAIN_ID } from "../../chain/rest.js";
import { plimsollAbi } from "../../chain/generated/contracts.js";
import { AddressFull } from "../../ui/AddressFull.js";
import { Notice } from "../../ui/Notice.js";
import { COULD_NOT_CHECK } from "../../ui/refusals.js";
import {
  ageSeconds, declaresNothingOwed, epochView, failedReads, formatAge, formatBps, formatFusd, formatQor, isStale, liveShortfalls,
  statusLine, type EpochTuple, type EpochView,
} from "./epochStats.js";
import { useLiveChecks, type LiveChecks } from "./liveChecks.js";

const HISTORY = 10;
const base = { abi: plimsollAbi, chainId: CHAIN_ID } as const;

function Freshness({ e }: { e: EpochView }) {
  const age = ageSeconds(e, Date.now());
  return isStale(e, Date.now())
    ? <Notice tone="warn">Epoch {e.epoch.toString()} is the latest one, but it was published {formatAge(age)} ago. Reserves may have changed since, so treat this as out of date until a new epoch is published.</Notice>
    : <p className="muted">Published {formatAge(age)} ago.</p>;
}

function Live({ e, live, loading, failed }: { e: EpochView; live?: LiveChecks; loading: boolean; failed: boolean }) {
  if (failed) return <Notice tone="warn">Couldn't read the reserve accounts' balances or the auditor's key just now, so the live check below is missing. {COULD_NOT_CHECK}</Notice>;
  if (!live) return <p className="muted">{loading ? "Reading the reserve accounts' balances right now…" : ""}</p>;
  const short = liveShortfalls(e, live);
  return (
    <>
      <h2>Right now</h2>
      {short.length > 0
        ? <Notice tone="error">Right now the reserves are below what epoch {e.epoch.toString()} says customers are owed, in {short.join(" and ")}. Reserves have moved since it was published.</Notice>
        : <Notice tone="ok">Right now the reserves still cover what epoch {e.epoch.toString()} says customers are owed.</Notice>}
      <table>
        <tbody>
          <tr><th>QOR in the reserves now</th><td>{formatQor(live.qor)}</td><td>owed in epoch {e.epoch.toString()}: {formatQor(e.liabQor)}</td></tr>
          <tr><th>fUSD in the reserves now</th><td>{formatFusd(live.fusd)}</td><td>owed in epoch {e.epoch.toString()}: {formatFusd(e.liabFusd)}</td></tr>
        </tbody>
      </table>
    </>
  );
}

function Latest({ e, live, loading, failed, pinned }: { e: EpochView; live?: LiveChecks; loading: boolean; failed: boolean; pinned: string }) {
  const keyChanged = live !== undefined && live.auditorKeyHash !== pinned;
  return (
    <>
      <Notice tone={e.solvent ? "ok" : "error"}>{statusLine(e)}</Notice>
      <Freshness e={e} />
      {declaresNothingOwed(e) && <Notice tone="warn">This epoch declares that customers are owed nothing, so it says little about the reserves.</Notice>}
      <table>
        <thead><tr><th /><th>Reserves (when published)</th><th>Owed to customers</th><th>Ratio</th><th>Quantum-protected share</th></tr></thead>
        <tbody>
          <tr><th>QOR</th><td>{formatQor(e.resQor)}</td><td>{formatQor(e.liabQor)}</td><td>{formatBps(e.ratioQorBps)}</td><td>{formatBps(e.pqShareQorBps)}</td></tr>
          <tr><th>fUSD</th><td>{formatFusd(e.resFusd)}</td><td>{formatFusd(e.liabFusd)}</td><td>{formatBps(e.ratioFusdBps)}</td><td>{formatBps(e.pqShareFusdBps)}</td></tr>
        </tbody>
      </table>
      <p className="muted">The quantum-protected share is the part of the reserves held by accounts whose ML-DSA-87 key is registered and possession-proven, read with QoreChain's <code>pqcKeyStatus</code> when the epoch was published.</p>
      <Live e={e} live={live} loading={loading} failed={failed} />
      {keyChanged && <Notice tone="error">The auditor's post-quantum key is no longer the one pinned when this contract was deployed, so no new epoch can be published here. The latest epoch above will go stale.</Notice>}
    </>
  );
}

export function Dashboard({ contract }: { contract: Address }) {
  const head = useReadContracts({
    contracts: ["epochCount", "auditor", "publisher", "exchangeId", "reserves", "fusd", "auditorKeyHash"].map((functionName) => ({ ...base, address: contract, functionName })),
  });
  const [count, auditor, publisher, exchangeId, reserves, fusd, pinned] = (head.data ?? []).map((r) => r.result) as [bigint?, Address?, Address?, string?, (readonly Address[])?, Address?, string?];
  const numbers = count ? Array.from({ length: Math.min(Number(count), HISTORY) }, (_, i) => count - BigInt(i)) : [];
  const details = useReadContracts({
    contracts: numbers.flatMap((n) => [
      { ...base, address: contract, functionName: "epochs", args: [n] } as const,
      { ...base, address: contract, functionName: "disputeCount", args: [n] } as const,
    ]),
    query: { enabled: numbers.length > 0 },
  });
  const live = useLiveChecks(reserves, fusd, auditor);

  if (head.isLoading) return <p>Reading Plimsoll from QoreChain testnet…</p>;
  if (head.error || failedReads(head.data) || (numbers.length > 0 && !details.isLoading && (details.error || failedReads(details.data)))) {
    return <Notice tone="error">{COULD_NOT_CHECK} Nothing below can be taken as the current state.</Notice>;
  }
  const epochs = numbers.flatMap((n, i) => {
    const t = details.data?.[2 * i]?.result as EpochTuple | undefined;
    const d = details.data?.[2 * i + 1]?.result as bigint | undefined;
    return t ? [epochView(n, t, d ?? 0n)] : [];
  });

  return (
    <section>
      <h1>Proof of reserves{exchangeId ? `: ${exchangeId}` : ""}</h1>
      {count === 0n && <Notice>No epoch has been published yet.</Notice>}
      {epochs[0] && <Latest e={epochs[0]} live={live.data} loading={live.isLoading} failed={live.isError} pinned={pinned ?? ""} />}
      {epochs.length > 0 && (
        <>
          <h2>History</h2>
          <table>
            <thead><tr><th>Epoch</th><th>Status</th><th>QOR ratio</th><th>fUSD ratio</th><th>Disputes filed</th><th>Published (UTC)</th></tr></thead>
            <tbody>
              {epochs.map((e) => (
                <tr key={e.epoch.toString()}>
                  <td>{e.epoch.toString()}</td>
                  <td>{e.solvent ? "SOLVENT" : "SHORTFALL"}</td>
                  <td>{formatBps(e.ratioQorBps)}</td>
                  <td>{formatBps(e.ratioFusdBps)}</td>
                  <td>{e.disputes.toString()}</td>
                  <td>{e.publishedAt.toISOString().slice(0, 16).replace("T", " ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted">A dispute is a customer's signed claim that their entry is missing or wrong. Anyone with a registered post-quantum key can file one, so the count is a signal to look closer, not proof.</p>
        </>
      )}
      <h2>Who signs</h2>
      <dl>
        <dt>Auditor (pinned post-quantum key)</dt><dd>{auditor ? <AddressFull address={auditor} /> : "…"}</dd>
        <dt>Publisher bot (scoped window, Plimsoll only)</dt><dd>{publisher ? <AddressFull address={publisher} /> : "…"}</dd>
        <dt>Contract</dt><dd><AddressFull address={contract} /></dd>
      </dl>
      <h2>Reserve accounts ({reserves?.length ?? 0} of 20)</h2>
      <ul className="plain">{reserves?.map((r) => <li key={r}><AddressFull address={r} /></li>)}</ul>
    </section>
  );
}
