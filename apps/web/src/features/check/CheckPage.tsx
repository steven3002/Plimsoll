import { parseProofFile, rootFromProof, type ProofFile } from "merkle-sum";
import { CircleCheck, CircleX, Clock, FlaskConical, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { Address, Hex } from "viem";
import { usePublicClient } from "wagmi";

import { CHAIN_ID } from "../../chain/rest.js";
import { plimsollAbi } from "../../chain/generated/contracts.js";
import { Notice } from "../../ui/Notice.js";
import { Proves } from "../../ui/Proves.js";
import { COULD_NOT_CHECK } from "../../ui/refusals.js";
import { epochNote, formatUnits6 } from "../dashboard/epochStats.js";
import { useEpochs } from "../dashboard/useEpochs.js";
import { VerdictCard, VerdictError, VerdictLoading } from "../dashboard/Verdict.js";
import { DisputeForm } from "../disputes/DisputeForm.js";
import { DropZone } from "./DropZone.js";
import { InclusionLadder, type OnChain } from "./InclusionLadder.js";

export const SAMPLE_URL = "/demo/demo-alice-epoch-3.json";

export interface CheckResult {
  included: boolean;
  leaf: Hex;
  message: string;
}

/** "0.12 QOR and 120 fUSD", leaving out an asset the customer holds none of. */
function holding(proof: ProofFile): { text: string; plural: boolean } {
  const parts = [[BigInt(proof.balanceQor), "QOR"], [BigInt(proof.balanceFusd), "fUSD"]] as const;
  const held = parts.filter(([v]) => v > 0n).map(([v, a]) => `${formatUnits6(v)} ${a}`);
  return held.length === 0 ? { text: "entry", plural: false } : { text: held.join(" and "), plural: held.length > 1 };
}

/** Compares the root a proof file reaches with the epoch's root and liabilities as published on chain. */
export function checkProof(proof: ProofFile, onChain: { root: Hex; liabQor: bigint; liabFusd: bigint } | null): CheckResult {
  const reached = rootFromProof(proof);
  if (!onChain) return { included: false, leaf: reached.leaf, message: `Epoch ${proof.epoch} hasn't been published yet.` };
  const matches = reached.hash.toLowerCase() === onChain.root.toLowerCase() && reached.sumQor === onChain.liabQor && reached.sumFusd === onChain.liabFusd;
  const h = holding(proof);
  return matches
    ? { included: true, leaf: reached.leaf, message: `Your ${h.text} ${h.plural ? "are" : "is"} included in epoch ${proof.epoch}.` }
    : { included: false, leaf: reached.leaf, message: `Your entry isn't in epoch ${proof.epoch}. You can file a dispute.` };
}

type Phase =
  | { k: "empty" }
  | { k: "bad-file"; error: string }
  | { k: "reading"; proof: ProofFile }
  | { k: "read-error"; proof: ProofFile }
  | { k: "done"; proof: ProofFile; onChain: OnChain | null; result: CheckResult; latest: bigint };

function EpochSide({ contract, epoch }: { contract: Address; epoch: bigint }) {
  const state = useEpochs(contract, epoch);
  if (state.status === "loading") return <VerdictLoading />;
  if (state.status === "error") return <VerdictError retry={state.retry} />;
  const e = state.epochs.find((x) => x.epoch === epoch);
  return e ? <VerdictCard e={e} exchangeId={state.head.exchangeId} auditor={state.head.auditor} latest={state.head.count} compact /> : null;
}

export function CheckPage({ contract }: { contract: `0x${string}` }) {
  const client = usePublicClient({ chainId: CHAIN_ID });
  const [phase, setPhase] = useState<Phase>({ k: "empty" });
  const [isSample, setIsSample] = useState(false);
  const [disputing, setDisputing] = useState(false);
  const [params] = useSearchParams();
  const sample = params.get("sample") === "1";

  const check = useCallback(async (p: ProofFile) => {
    if (!client) return;
    setPhase({ k: "reading", proof: p });
    try {
      const epoch = BigInt(p.epoch);
      const count = await client.readContract({ address: contract, abi: plimsollAbi, functionName: "epochCount" });
      let onChain = null;
      if (epoch >= 1n && epoch <= count) {
        const e = await client.readContract({ address: contract, abi: plimsollAbi, functionName: "epochs", args: [epoch] });
        onChain = { root: e[0], liabQor: e[1], liabFusd: e[2] };
      }
      setPhase({ k: "done", proof: p, onChain, result: checkProof(p, onChain), latest: count });
    } catch {
      setPhase({ k: "read-error", proof: p });
    }
  }, [client, contract]);

  const open = useCallback(async (file: File | undefined, fromSample = false) => {
    setDisputing(false);
    setIsSample(fromSample);
    if (!file) return;
    let p: ProofFile;
    try {
      p = parseProofFile(JSON.parse(await file.text()));
      if (p.contract.toLowerCase() !== contract.toLowerCase()) throw new Error("This proof file is for a different Plimsoll contract.");
      rootFromProof(p);
    } catch (err) {
      setPhase({ k: "bad-file", error: err instanceof SyntaxError ? "This is not a Plimsoll proof file (version 1)." : err instanceof Error ? err.message : String(err) });
      return;
    }
    await check(p);
  }, [check, contract]);

  useEffect(() => {
    if (!sample || !client) return;
    fetch(SAMPLE_URL).then((r) => { if (!r.ok) throw new Error(); return r.text(); })
      .then((t) => open(new File([t], "demo-alice-epoch-3.json"), true), () => setPhase({ k: "bad-file", error: "The sample proof file couldn't be loaded. Try again in a moment." }));
  }, [sample, client, open]);

  const proof = phase.k === "reading" || phase.k === "read-error" || phase.k === "done" ? phase.proof : null;

  return (
    <div className="wrap-page">
      <p className="eyebrow">No wallet · no fee</p>
      <h1 className="h-page mt-3">Check my balance</h1>
      <p className="mt-3 max-w-[62ch] text-[17px] leading-7 text-muted">Open the proof file your exchange gave you. It stays on this device: nothing is uploaded. Your browser rebuilds your entry and climbs to the total published on chain.</p>

      {!proof && (
        <div className="mt-8 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <DropZone onFile={(f) => open(f)} hint="A .json file named after your account, for example demo-alice.json." />
            {phase.k === "bad-file" && <Notice tone="error">{phase.error}</Notice>}
          </div>
          <div className="panel p-5">
            <p className="font-bold">No proof file?</p>
            <p className="mt-1 text-[15px] text-muted">Run the real check on a demo customer's file against the total published on chain.</p>
            <Link to="/check?sample=1" className="btn-quiet mt-4 w-full">Try a sample customer</Link>
            <details className="mt-4 text-[15px]">
              <summary className="link cursor-pointer list-none">What is a proof file?</summary>
              <p className="mt-2 text-muted">Each epoch, the exchange gives every customer a small file with their balance, a random salt and the path of neighbouring totals up to the published total. With it, anyone can check that one entry is counted, without seeing anyone's name.</p>
            </details>
          </div>
        </div>
      )}

      {proof && (
        <div className="mt-8 grid items-start gap-8 lg:grid-cols-[1.4fr_1fr]">
          <div className="min-w-0">
            {isSample && (
              <p className="mb-4 flex items-start gap-2 rounded-[14px] bg-demo-tint px-4 py-3 text-[14px] text-demo">
                <FlaskConical size={18} aria-hidden className="mt-0.5 shrink-0" />
                <span><b>Demo customer demo-alice: synthetic data.</b> Its salt is public because the customer isn't real; a real proof file stays private.</span>
              </p>
            )}
            <p className="text-[14px] text-muted">Read {proof.accountId}'s file for epoch {proof.epoch}.</p>
            {phase.k === "reading" && <p role="status" className="mt-3 inline-flex items-center gap-2 text-[16px]"><Clock size={18} aria-hidden /> Reading epoch {proof.epoch} from QoreChain…</p>}
            {phase.k === "read-error" && (
              <Notice tone="warn" action={<button type="button" className="btn-dark" onClick={() => check(proof)}><RefreshCw size={16} aria-hidden /> Try again</button>}>
                Couldn't read epoch {proof.epoch} from QoreChain testnet, so your file hasn't been checked yet. {COULD_NOT_CHECK}
              </Notice>
            )}
            {phase.k === "done" && (
              <>
                <p role="status" className={`mt-2 flex items-start gap-2 text-[22px] font-extrabold leading-8 tracking-tightish ${phase.result.included ? "text-ok" : "text-bad"}`}>
                  {phase.result.included ? <CircleCheck size={26} aria-hidden className="mt-1 shrink-0" /> : <CircleX size={26} aria-hidden className="mt-1 shrink-0" />}
                  {phase.result.message}
                </p>
                {epochNote(BigInt(proof.epoch), phase.latest) && <Notice tone="warn">{epochNote(BigInt(proof.epoch), phase.latest)}</Notice>}
                {phase.result.included && BigInt(proof.epoch) === phase.latest && <p className="mt-1 text-[15px] text-muted">This is the latest epoch.</p>}
                <div className="mt-6"><InclusionLadder proof={proof} onChain={phase.onChain} /></div>
                <p className="mt-3 text-[14px] text-muted">Nothing was uploaded.</p>
                {phase.onChain && !phase.result.included && !disputing && <button type="button" className="btn-primary mt-5" onClick={() => setDisputing(true)}>Dispute epoch {proof.epoch}</button>}
                <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-[15px]">
                  <button type="button" className="link" onClick={() => { setPhase({ k: "empty" }); setIsSample(false); }}>Check another file</button>
                  {phase.onChain && phase.result.included && !disputing && <button type="button" className="text-muted underline underline-offset-4" onClick={() => setDisputing(true)}>Something wrong with this balance?</button>}
                </div>
                {disputing && phase.onChain && <DisputeForm contract={contract} epoch={BigInt(proof.epoch)} leafHash={phase.result.leaf} onBack={() => setDisputing(false)} />}
              </>
            )}
          </div>
          <aside className="space-y-4">
            {BigInt(proof.epoch) >= 1n && (phase.k !== "done" || phase.onChain) && <EpochSide contract={contract} epoch={BigInt(proof.epoch)} />}
            <Proves compact />
          </aside>
        </div>
      )}
    </div>
  );
}
