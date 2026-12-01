import { parseProofFile, rootFromProof, type ProofFile } from "merkle-sum";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { Hex } from "viem";
import { usePublicClient } from "wagmi";

import { CHAIN_ID } from "../../chain/rest.js";
import { plimsollAbi } from "../../chain/generated/contracts.js";
import { Notice } from "../../ui/Notice.js";
import { COULD_NOT_CHECK } from "../../ui/refusals.js";
import { epochNote, formatFusd, formatQor } from "../dashboard/epochStats.js";
import { DisputeForm } from "../disputes/DisputeForm.js";
import { InclusionLadder, type OnChain } from "./InclusionLadder.js";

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
  const client = usePublicClient({ chainId: CHAIN_ID });
  const [proof, setProof] = useState<ProofFile | null>(null);
  const [result, setResult] = useState<CheckResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [latest, setLatest] = useState<bigint | null>(null);
  const [published, setPublished] = useState<OnChain | null>(null);
  const [params] = useSearchParams();
  const sample = params.get("sample") === "1";
  useEffect(() => {
    if (!sample || !client) return;
    fetch("/demo/demo-alice-epoch-3.json").then((r) => r.text()).then((t) => open(new File([t], "demo-alice-epoch-3.json")), () => setError(COULD_NOT_CHECK));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sample, client]);

  async function open(file: File | undefined) {
    setProof(null);
    setResult(null);
    setError(null);
    setLatest(null);
    if (!file || !client) return;
    let p: ProofFile;
    try {
      p = parseProofFile(JSON.parse(await file.text()));
      if (p.contract.toLowerCase() !== contract.toLowerCase()) throw new Error("This proof file is for a different Plimsoll contract.");
      rootFromProof(p);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      return;
    }
    try {
      const epoch = BigInt(p.epoch);
      const count = await client.readContract({ address: contract, abi: plimsollAbi, functionName: "epochCount" });
      let onChain = null;
      if (epoch >= 1n && epoch <= count) {
        const e = await client.readContract({ address: contract, abi: plimsollAbi, functionName: "epochs", args: [epoch] });
        onChain = { root: e[0], liabQor: e[1], liabFusd: e[2] };
      }
      setProof(p);
      setPublished(onChain);
      setLatest(count);
      setResult(checkProof(p, onChain));
    } catch {
      setError(COULD_NOT_CHECK);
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
          <InclusionLadder proof={proof} onChain={published} />
          <p>Account <b>{proof.accountId}</b>, epoch {proof.epoch}. Your entry's hash: <code className="wrap">{result.leaf}</code></p>
          {latest !== null && epochNote(BigInt(proof.epoch), latest) && <Notice tone="warn">{epochNote(BigInt(proof.epoch), latest)}</Notice>}
          {BigInt(proof.epoch) >= 1n && <DisputeForm contract={contract} epoch={BigInt(proof.epoch)} leafHash={result.leaf} />}
        </>
      )}
    </section>
  );
}
