import { keyStatus } from "bowline";
import { useQuery } from "@tanstack/react-query";
import { CircleCheck, CircleX, Copy, RefreshCw } from "lucide-react";
import { useState } from "react";
import { isAddress, type Hex } from "viem";
import { useAccount, usePublicClient, useReadContracts, useWriteContract } from "wagmi";

import { CHAIN_ID } from "../../chain/rest.js";
import { plimsollAbi } from "../../chain/generated/contracts.js";
import { AddressFull } from "../../ui/AddressFull.js";
import { explorerTx, OutLink, short } from "../../ui/Explorer.js";
import { Notice } from "../../ui/Notice.js";
import { TxSteps, type TxStep } from "../../ui/TxSteps.js";
import { COULD_NOT_CHECK, refusal } from "../../ui/refusals.js";
import { DropZone } from "../check/DropZone.js";
import { failedReads } from "../dashboard/epochStats.js";
import { formatUtc } from "../dashboard/loadLine.js";

interface ReserveApproval {
  kind: "plimsoll-reserve-approval";
  version: 1;
  contract: string;
  reserve: string;
  expiresAt: string;
  nonce: string;
  signature: Hex;
}

export function parseReserveApproval(text: string): ReserveApproval {
  let a: Partial<ReserveApproval>;
  try {
    a = JSON.parse(text) as Partial<ReserveApproval>;
  } catch {
    throw new Error("This is not a Plimsoll reserve approval.");
  }
  if (a.kind !== "plimsoll-reserve-approval" || a.version !== 1) throw new Error("This is not a Plimsoll reserve approval.");
  if (!isAddress(a.contract ?? "") || !isAddress(a.reserve ?? "")) throw new Error("The approval's addresses are malformed.");
  if (!/^[0-9]{1,20}$/.test(a.expiresAt ?? "") || !/^[0-9]+$/.test(a.nonce ?? "") || !/^0x[0-9a-fA-F]{9254}$/.test(a.signature ?? "")) throw new Error("The approval's nonce or signature is malformed.");
  return a as ReserveApproval;
}

/** `/reserves`: the exchange admin's list of reserve accounts, and adding one from its signed approval. */
export function RegisterReserve({ contract }: { contract: `0x${string}` }) {
  const { address } = useAccount();
  const client = usePublicClient({ chainId: CHAIN_ID });
  const reads = useReadContracts({
    contracts: [
      { address: contract, abi: plimsollAbi, functionName: "admin", chainId: CHAIN_ID },
      { address: contract, abi: plimsollAbi, functionName: "exchangeId", chainId: CHAIN_ID },
      { address: contract, abi: plimsollAbi, functionName: "reserves", chainId: CHAIN_ID },
    ],
  });
  const unreadable = !reads.isLoading && (Boolean(reads.error) || failedReads(reads.data));
  const [admin, exchangeId, reserves] = (reads.data ?? []).map((r) => r.result) as [string?, string?, (readonly string[])?];
  const [approval, setApproval] = useState<ReserveApproval | null>(null);
  const [pasted, setPasted] = useState("");
  const [fileError, setFileError] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: React.ReactNode } | null>(null);
  const [step, setStep] = useState<TxStep>("review");
  const [copied, setCopied] = useState(false);
  const write = useWriteContract();
  const key = useQuery({ queryKey: ["plimsoll-key", approval?.reserve], queryFn: () => keyStatus(client!, approval!.reserve as `0x${string}`), enabled: Boolean(client && approval), retry: 1 });

  function take(text: string) {
    setFileError(null);
    setMessage(null);
    setStep("review");
    try {
      const a = parseReserveApproval(text);
      if (a.contract.toLowerCase() !== contract.toLowerCase()) throw new Error("This approval is for a different Plimsoll contract.");
      setApproval(a);
    } catch (err) {
      setApproval(null);
      setFileError(err instanceof Error ? err.message : String(err));
    }
  }

  const count = reserves?.length ?? 0;
  const expired = approval ? BigInt(approval.expiresAt) < BigInt(Math.floor(Date.now() / 1000)) : false;
  const precheck = !approval ? null
    : unreadable || key.isError ? COULD_NOT_CHECK
    : expired ? "This approval has expired. Ask the reserve account to sign again."
    : reserves?.some((r) => r.toLowerCase() === approval.reserve.toLowerCase()) ? "This account is already a registered reserve."
    : count >= 20 ? "Plimsoll tracks at most 20 reserve accounts."
    : key.data && !(key.data.registered && key.data.possessionProven) ? "This reserve account has no proven post-quantum key yet. Send one transaction from QoreX first."
    : !address || (admin && address.toLowerCase() !== admin.toLowerCase()) ? "Only the exchange admin who deployed Plimsoll can add reserves. Connect that account."
    : null;

  async function submit() {
    setMessage(null);
    try {
      if (!approval) return;
      const a = approval;
      if (a.contract.toLowerCase() !== contract.toLowerCase()) throw new Error("This approval is for a different Plimsoll contract.");
      if (BigInt(a.expiresAt) < BigInt(Math.floor(Date.now() / 1000))) throw new Error("This approval has expired. Ask the reserve account to sign again.");
      if (unreadable) throw new Error(COULD_NOT_CHECK);
      if (admin && address?.toLowerCase() !== admin.toLowerCase()) throw new Error("Only the exchange admin who deployed Plimsoll can add reserves. Connect that account.");
      setStep("signing");
      const hash = await write.writeContractAsync({ address: contract, abi: plimsollAbi, functionName: "addReserve", chainId: CHAIN_ID, args: [a.reserve as `0x${string}`, BigInt(a.expiresAt), BigInt(a.nonce), a.signature] });
      setStep("waiting");
      await client?.waitForTransactionReceipt({ hash });
      setStep("done");
      setMessage({ tone: "ok", text: <>Reserve added (transaction <OutLink href={explorerTx(hash)}><span className="mono">{short(hash, 8, 6)}</span></OutLink>).</> });
      await reads.refetch();
    } catch (err) {
      setStep("review");
      setMessage({ tone: "error", text: refusal(err, "reserve") });
    }
  }

  const signLink = `${window.location.origin}/reserves/sign`;
  return (
    <div className="wrap-page max-w-[960px]">
      <p className="eyebrow">For operators · exchange admin</p>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <h1 className="h-page">Reserve accounts</h1>
        <p className="mono text-[18px] font-semibold">{unreadable ? "not checked" : `${count} of 20`}</p>
      </div>
      <p className="mt-3 max-w-[62ch] text-[17px] leading-7 text-muted">A reserve counts only after it proves, with its own post-quantum key, that it belongs to <b className="text-ink">{exchangeId ?? "…"}</b>. At most 20.</p>
      {unreadable && <Notice tone="warn" action={<button type="button" className="btn-dark" onClick={() => reads.refetch()}><RefreshCw size={16} aria-hidden /> Try again</button>}>{COULD_NOT_CHECK}</Notice>}
      <ul className="mt-6 grid gap-3 md:grid-cols-2">
        {reserves?.map((r) => (
          <li key={r} className="rounded-[18px] border-1.5 border-line p-4">
            <AddressFull address={r} link />
            <p className="mt-2 inline-flex items-center gap-1 text-[14px] font-semibold text-ok"><CircleCheck size={16} aria-hidden /> Registered</p>
          </li>
        ))}
      </ul>

      <section aria-labelledby="add" className="mt-10">
        <h2 id="add" className="h-section">Add a reserve</h2>
        {count >= 20 ? <Notice tone="info">Plimsoll tracks at most 20 reserve accounts.</Notice> : (
          <ol className="mt-4 space-y-6">
            <li>
              <p className="font-bold">1. Send the reserve account this link</p>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <code className="mono rounded-[12px] bg-soft px-3 py-2 text-[14px] break-all">{signLink}</code>
                <button type="button" className="btn-quiet min-h-[44px]" onClick={() => navigator.clipboard.writeText(signLink).then(() => setCopied(true))}><Copy size={16} aria-hidden /> {copied ? "Copied" : "Copy link"}</button>
              </div>
            </li>
            <li>
              <p className="font-bold">2. Open the approval file it sends back</p>
              <div className="mt-2"><DropZone onFile={async (f) => f && take(await f.text())} label="Open approval file" hint="Or paste it below." /></div>
              <details className="mt-3">
                <summary className="link cursor-pointer list-none">Paste the approval instead</summary>
                <textarea rows={4} value={pasted} onChange={(e) => setPasted(e.target.value)} aria-label="Paste a reserve approval" className="field mono mt-2 py-3 text-[12px]" />
                <button type="button" className="btn-quiet mt-2" onClick={() => take(pasted)} disabled={!pasted}>Read pasted approval</button>
              </details>
              {fileError && <Notice tone="error">{fileError}</Notice>}
            </li>
          </ol>
        )}

        {approval && (
          <div className="card mt-6 p-5 sm:p-6">
            <p className="text-[20px] font-extrabold">Review</p>
            <dl className="mt-3 grid gap-x-4 gap-y-2 text-[15px] sm:grid-cols-[10rem_1fr]">
              <dt className="text-muted">Reserve</dt><dd className="min-w-0"><AddressFull address={approval.reserve} /></dd>
              <dt className="text-muted">Contract</dt><dd className="inline-flex items-center gap-1.5 font-semibold text-ok"><CircleCheck size={16} aria-hidden /> This Plimsoll</dd>
              <dt className="text-muted">Expires</dt><dd className={expired ? "font-semibold text-bad" : ""}>{formatUtc(new Date(Number(approval.expiresAt) * 1000))}</dd>
              <dt className="text-muted">Signature</dt><dd>Well-formed, {((approval.signature.length - 2) / 2).toLocaleString("en-US")} bytes</dd>
              <dt className="text-muted">Key status now</dt>
              <dd className="font-semibold">{key.isLoading ? <span className="text-muted">Checking…</span> : key.data && key.data.registered && key.data.possessionProven
                ? <span className="inline-flex items-center gap-1.5 text-ok"><CircleCheck size={16} aria-hidden /> Registered and proven</span>
                : key.data ? <span className="inline-flex items-center gap-1.5 text-bad"><CircleX size={16} aria-hidden /> Not proven</span> : <span className="text-muted">Not checked</span>}</dd>
            </dl>
            {precheck && <Notice tone="warn">{precheck}</Notice>}
            {step !== "review" && <TxSteps step={step} />}
            {step !== "done" && (
              <div className="mt-5 flex flex-wrap items-center gap-4">
                <button type="button" className="btn-primary" onClick={submit} disabled={Boolean(precheck) || step !== "review"}>Add {short(approval.reserve)} as reserve {count + 1} of 20</button>
                <button type="button" className="link" onClick={() => setApproval(null)}>Cancel</button>
              </div>
            )}
          </div>
        )}
        {message && <Notice tone={message.tone}>{message.text}</Notice>}
      </section>
    </div>
  );
}
