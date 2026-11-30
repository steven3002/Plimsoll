import { parseProofFile, rootFromProof, type ProofFile } from "merkle-sum";
import { useState } from "react";
import type { Hex } from "viem";
import { usePublicClient } from "wagmi";

import { plimsollAbi } from "../../chain/generated/contracts.js";
import { Notice } from "../../ui/Notice.js";
import { formatFusd, formatQor } from "../dashboard/epochStats.js";
import { DisputeForm } from "../disputes/DisputeForm.js";

export interface CheckResult {
  included: boolean;
  leaf: Hex;
  message: string;
}

/** Compares the root a proof file reaches with the epoch's root and liabilities as published on chain. */
export function checkProof(proof: ProofFile, onChain: { root: Hex; liabQor: bigint; liabFusd: bigint } | null): CheckResult {
  const reached = rootFromProof(proof);
  const what = `${formatQor(BigInt(proof.balanceQor))} and ${formatFusd(BigInt(proof.balanceFusd))}`;
  if (!onChain) return { included: false, leaf: reached.leaf, message: `Epoch ${proof.epoch} hasn't been published yet.` };
  const matches = reached.hash.toLowerCase() === onChain.root.toLowerCase() && reached.sumQor === onChain.liabQor && reached.sumFusd === onChain.liabFusd;
  return matches
    ? { included: true, leaf: reached.leaf, message: `Your ${what} are included in epoch ${proof.epoch}.` }
    : { included: false, leaf: reached.leaf, message: `Your entry isn't in epoch ${proof.epoch}. You can file a dispute.` };
}

export function CheckPage({ contract }: { contract: `0x${string}` }) {
  const client = usePublicClient();
  const [proof, setProof] = useState<ProofFile | null>(null);
  const [result, setResult] = useState<CheckResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function open(file: File | undefined) {
    setProof(null);
    setResult(null);
    setError(null);
    if (!file || !client) return;
    try {
      const p = parseProofFile(JSON.parse(await file.text()));
      if (p.contract.toLowerCase() !== contract.toLowerCase()) throw new Error("This proof file is for a different Plimsoll contract.");
      const epoch = BigInt(p.epoch);
      const count = await client.readContract({ address: contract, abi: plimsollAbi, functionName: "epochCount" });
      let onChain = null;
      if (epoch >= 1n && epoch <= count) {
        const e = await client.readContract({ address: contract, abi: plimsollAbi, functionName: "epochs", args: [epoch] });
        onChain = { root: e[0], liabQor: e[1], liabFusd: e[2] };
      }
      setProof(p);
      setResult(checkProof(p, onChain));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <section>
      <h1>Check my balance</h1>
      <p>Open the proof file the exchange gave you. Your browser rebuilds your entry and checks it against the root published on chain. Nothing is uploaded.</p>
      <label className="file">Open proof file <input type="file" accept="application/json,.json" onChange={(e) => open(e.target.files?.[0])} /></label>
      {error && <Notice tone="error">{error}</Notice>}
      {proof && result && (
        <>
          <Notice tone={result.included ? "ok" : "warn"}>{result.message}</Notice>
          <p>Account <b>{proof.accountId}</b>, epoch {proof.epoch}. Your entry's hash: <code className="wrap">{result.leaf}</code></p>
          {BigInt(proof.epoch) >= 1n && <DisputeForm contract={contract} epoch={BigInt(proof.epoch)} leafHash={result.leaf} />}
        </>
      )}
    </section>
  );
}
