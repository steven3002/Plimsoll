import { useReadContracts } from "wagmi";

import { plimsollAbi } from "../../chain/generated/contracts.js";
import { AddressFull } from "../../ui/AddressFull.js";
import { Notice } from "../../ui/Notice.js";
import { epochView, formatBps, formatFusd, formatQor, statusLine, type EpochTuple, type EpochView } from "./epochStats.js";

const HISTORY = 10;

function Latest({ e }: { e: EpochView }) {
  return (
    <>
      <Notice tone={e.solvent ? "ok" : "error"}>{statusLine(e)}</Notice>
      <table>
        <thead><tr><th /><th>Reserves (on chain)</th><th>Owed to customers</th><th>Ratio</th><th>Quantum-protected share</th></tr></thead>
        <tbody>
          <tr><th>QOR</th><td>{formatQor(e.resQor)}</td><td>{formatQor(e.liabQor)}</td><td>{formatBps(e.ratioQorBps)}</td><td>{formatBps(e.pqShareQorBps)}</td></tr>
          <tr><th>fUSD</th><td>{formatFusd(e.resFusd)}</td><td>{formatFusd(e.liabFusd)}</td><td>{formatBps(e.ratioFusdBps)}</td><td>{formatBps(e.pqShareFusdBps)}</td></tr>
        </tbody>
      </table>
      <p className="muted">The quantum-protected share is the part of the reserves held by accounts whose ML-DSA-87 key is registered and possession-proven, read with QoreChain's <code>pqcKeyStatus</code> when the epoch was published.</p>
    </>
  );
}

export function Dashboard({ contract }: { contract: `0x${string}` }) {
  const base = useReadContracts({
    contracts: [
      { address: contract, abi: plimsollAbi, functionName: "epochCount" },
      { address: contract, abi: plimsollAbi, functionName: "auditor" },
      { address: contract, abi: plimsollAbi, functionName: "publisher" },
      { address: contract, abi: plimsollAbi, functionName: "exchangeId" },
      { address: contract, abi: plimsollAbi, functionName: "reserves" },
    ],
  });
  const [count, auditor, publisher, exchangeId, reserves] = (base.data ?? []).map((r) => r.result) as [bigint?, string?, string?, string?, (readonly string[])?];
  const numbers = count ? Array.from({ length: Math.min(Number(count), HISTORY) }, (_, i) => count - BigInt(i)) : [];
  const details = useReadContracts({
    contracts: numbers.flatMap((n) => [
      { address: contract, abi: plimsollAbi, functionName: "epochs", args: [n] } as const,
      { address: contract, abi: plimsollAbi, functionName: "disputeCount", args: [n] } as const,
    ]),
    query: { enabled: numbers.length > 0 },
  });
  const epochs = numbers.flatMap((n, i) => {
    const t = details.data?.[2 * i]?.result as EpochTuple | undefined;
    const d = details.data?.[2 * i + 1]?.result as bigint | undefined;
    return t ? [epochView(n, t, d ?? 0n)] : [];
  });

  if (base.error) return <Notice tone="error">Couldn't read Plimsoll from QoreChain testnet: {base.error.message}</Notice>;
  return (
    <section>
      <h1>Proof of reserves{exchangeId ? `: ${exchangeId}` : ""}</h1>
      {count === 0n && <Notice>No epoch has been published yet.</Notice>}
      {epochs[0] && <Latest e={epochs[0]} />}
      {epochs.length > 0 && (
        <>
          <h2>History</h2>
          <table>
            <thead><tr><th>Epoch</th><th>Status</th><th>QOR ratio</th><th>fUSD ratio</th><th>Disputes</th><th>Published (UTC)</th></tr></thead>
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
