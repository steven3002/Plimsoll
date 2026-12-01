import { detectQorex, signText } from "bowline";
import { CircleCheck, CircleX, Download, RefreshCw } from "lucide-react";
import { useState } from "react";
import type { Address, Hex } from "viem";
import { useAccount, usePublicClient, useReadContracts } from "wagmi";

import { CHAIN_ID } from "../../chain/rest.js";
import { plimsollAbi } from "../../chain/generated/contracts.js";
import { AddressFull } from "../../ui/AddressFull.js";
import { Notice } from "../../ui/Notice.js";
import { SignedText } from "../../ui/SignedText.js";
import { StepBar } from "../../ui/StepBar.js";
import { COULD_NOT_CHECK, refusal } from "../../ui/refusals.js";
import { failedReads, formatFusd, formatQor, nextEpochProblem } from "../dashboard/epochStats.js";
import { LoadLineBar } from "../dashboard/LoadLineBar.js";
import { ratioBps } from "../dashboard/loadLine.js";
import { useLiveChecks } from "../dashboard/liveChecks.js";
import { DropZone } from "../check/DropZone.js";
import { expiresIn, newNonce } from "../reserves/reserveText.js";
import { epochText, liabilitiesHash } from "./epochText.js";
import { PublishTracker } from "./PublishTracker.js";

const APPROVAL_TTL_SECONDS = 60 * 60;

interface RootFile {
  kind: "plimsoll-epoch";
  version: 1;
  contract: string;
  epoch: string;
  root: Hex;
  liabQor: string;
  liabFusd: string;
  customers: number;
}

export function parseRootFile(text: string): RootFile {
  const r = JSON.parse(text) as Partial<RootFile>;
  if (r.kind !== "plimsoll-epoch" || r.version !== 1) throw new Error("This is not a Plimsoll root.json (version 1).");
  if (!/^0x[0-9a-fA-F]{40}$/.test(r.contract ?? "") || !/^0x[0-9a-fA-F]{64}$/.test(r.root ?? "")) throw new Error("The root file's contract or root is malformed.");
  for (const f of [r.epoch, r.liabQor, r.liabFusd]) if (!/^(0|[1-9][0-9]*)$/.test(f ?? "")) throw new Error("The root file's numbers are malformed.");
  return r as RootFile;
}

function save(name: string, value: unknown) {
  const url = URL.createObjectURL(new Blob([`${JSON.stringify(value, null, 2)}\n`], { type: "application/json" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  URL.revokeObjectURL(url);
}

export function AuditorConsole({ contract }: { contract: `0x${string}` }) {
  const { address } = useAccount();
  const client = usePublicClient({ chainId: CHAIN_ID });
  const reads = useReadContracts({
    contracts: [
      { address: contract, abi: plimsollAbi, functionName: "auditor", chainId: CHAIN_ID },
      { address: contract, abi: plimsollAbi, functionName: "epochCount", chainId: CHAIN_ID },
      { address: contract, abi: plimsollAbi, functionName: "reserves", chainId: CHAIN_ID },
      { address: contract, abi: plimsollAbi, functionName: "fusd", chainId: CHAIN_ID },
    ],
  });
  const unreadable = !reads.isLoading && (Boolean(reads.error) || failedReads(reads.data));
  const [auditor, epochCount, reserves, fusd] = unreadable ? [undefined, undefined, undefined, undefined] : ((reads.data ?? []).map((r) => r.result) as [Address?, bigint?, (readonly Address[])?, Address?]);
  const live = useLiveChecks(reserves, fusd, auditor);
  const [root, setRoot] = useState<RootFile | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [signed, setSigned] = useState<{ epoch: bigint; approval: unknown; at: number } | null>(null);
  const [busy, setBusy] = useState(false);

  async function open(file: File | undefined) {
    setFileError(null);
    setMessage(null);
    setRoot(null);
    setSigned(null);
    if (!file) return;
    try {
      const r = parseRootFile(await file.text());
      if (r.contract.toLowerCase() !== contract.toLowerCase()) throw new Error("This root.json is for a different Plimsoll contract.");
      setRoot(r);
    } catch (err) {
      setFileError(err instanceof SyntaxError ? "This is not a Plimsoll root.json (version 1)." : err instanceof Error ? err.message : String(err));
    }
  }

  const isAuditor = Boolean(address && auditor && address.toLowerCase() === auditor.toLowerCase());
  const epochProblem = root ? nextEpochProblem(epochCount, BigInt(root.epoch)) : null;
  const precheck = unreadable ? `${COULD_NOT_CHECK} Nothing can be signed until the next epoch is known.`
    : epochProblem ? epochProblem
    : !isAuditor ? "Connect the registered auditor's account to sign epochs."
    : !detectQorex().canSignText ? "Signing needs QoreX with text signing, on QoreChain testnet."
    : null;

  async function sign() {
    setMessage(null);
    setBusy(true);
    try {
      if (!root || !address || !client) return;
      const problem = nextEpochProblem(epochCount, BigInt(root.epoch));
      if (problem) throw new Error(problem);
      if (!auditor || address.toLowerCase() !== auditor.toLowerCase()) throw new Error("Connect the registered auditor's account to sign epochs.");
      if (!detectQorex().canSignText) throw new Error("Signing needs QoreX with text signing, on QoreChain testnet.");
      const nonce = newNonce();
      const expiresAt = expiresIn(APPROVAL_TTL_SECONDS);
      const args = [BigInt(root.epoch), root.root, BigInt(root.liabQor), BigInt(root.liabFusd), expiresAt, nonce] as const;
      const text = epochText(contract, address, ...args);
      const onChain = await client.readContract({ address: contract, abi: plimsollAbi, functionName: "epochText", args });
      if (onChain !== text) throw new Error("The text to sign doesn't match the contract's; nothing was signed.");
      const sig = await signText({ chainId: "qorechain-diana", signer: address, text });
      const approval = { kind: "plimsoll-approval", version: 1, contract: root.contract, epoch: root.epoch, root: root.root, liabQor: root.liabQor, liabFusd: root.liabFusd, expiresAt: expiresAt.toString(), nonce: nonce.toString(), signature: sig.pqSignatureHex };
      save(`approval-epoch-${root.epoch}.json`, approval);
      setSigned({ epoch: BigInt(root.epoch), approval, at: Date.now() });
      setMessage({ tone: "ok", text: `Signed epoch ${root.epoch}. Hand approval-epoch-${root.epoch}.json to the publisher bot within the hour: it expires after that.` });
    } catch (err) {
      setMessage({ tone: "error", text: refusal(err, "epoch") });
    } finally {
      setBusy(false);
    }
  }

  const step = signed ? 4 : root ? (precheck ? 2 : 3) : 1;
  const owedQor = root ? BigInt(root.liabQor) : 0n;
  const owedFusd = root ? BigInt(root.liabFusd) : 0n;

  return (
    <div className="wrap-page max-w-[960px]">
      <p className="eyebrow">For operators · auditor</p>
      <h1 className="h-page mt-3">Auditor console</h1>
      <p className="mt-3 max-w-[62ch] text-[17px] leading-7 text-muted">Check the exchange's totals for the next epoch, then sign them with your post-quantum key. The publisher bot can submit only what you sign.</p>

      <div className="mt-6 grid gap-4 rounded-[20px] bg-soft p-5 md:grid-cols-3">
        <div className="min-w-0"><p className="label">Registered auditor</p><div className="mt-1">{auditor ? <AddressFull address={auditor} link /> : unreadable ? "not checked" : "Reading…"}</div></div>
        <div>
          <p className="label">Your account</p>
          <p className="mt-1 flex items-center gap-1.5 font-semibold">
            {!address ? <span className="text-muted">Not connected</span> : isAuditor ? <><CircleCheck size={18} aria-hidden className="text-ok" /> Matches</> : <><CircleX size={18} aria-hidden className="text-bad" /> Doesn't match</>}
          </p>
        </div>
        <div><p className="label">Next epoch</p><p className="mono mt-1 text-[20px] font-semibold">{epochCount !== undefined ? (epochCount + 1n).toString() : unreadable ? "not checked" : "…"}</p></div>
      </div>
      {unreadable && <Notice tone="warn" action={<button type="button" className="btn-dark" onClick={() => reads.refetch()}><RefreshCw size={16} aria-hidden /> Try again</button>}>{COULD_NOT_CHECK} Nothing can be signed until the next epoch is known.</Notice>}

      <div className="mt-8"><StepBar steps={["Open root.json", "Review", "Sign", "Published"]} current={step} /></div>

      {!signed && (
        <div className="mt-6">
          <DropZone onFile={open} label={root ? "Open another root.json" : "Open root.json"} hint="The prover writes root.json for each epoch. Reviewing needs no wallet." />
          {fileError && <Notice tone="error">{fileError}</Notice>}
        </div>
      )}

      {root && !signed && (
        <section aria-labelledby="review" className="mt-8">
          <h2 id="review" className="h-section">Review epoch {root.epoch}</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="rounded-[20px] border-1.5 border-ink p-5">
              <p className="font-bold">From the exchange's root.json</p>
              <dl className="mono mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[14px]">
                <dt className="font-sans text-muted">Customers</dt><dd>{root.customers}</dd>
                <dt className="font-sans text-muted">Owed QOR</dt><dd>{formatQor(owedQor)}</dd>
                <dt className="font-sans text-muted">Owed fUSD</dt><dd>{formatFusd(owedFusd)}</dd>
                <dt className="font-sans text-muted">Root</dt><dd className="break-all">{root.root}</dd>
              </dl>
            </div>
            <div className="rounded-[20px] border-1.5 border-ink p-5">
              <p className="font-bold">Reserves the contract would read now</p>
              {live.data ? (
                <div className="mt-3 space-y-3">
                  {([["QOR", live.data.qor, owedQor], ["fUSD", live.data.fusd, owedFusd]] as const).map(([asset, held, owed]) => (
                    <LoadLineBar key={asset} compact line={{ asset, held, owed, ratioBps: ratioBps(held, owed) ?? 10_000n, shareBps: 10_000n }} />
                  ))}
                  <p className="text-[13px] text-muted">Preview, not yet attested: the contract reads the reserves again at the moment the epoch is published.</p>
                </div>
              ) : <p className="mt-3 text-[14px] text-muted" role="status">{live.isError ? `Couldn't read the reserves just now. ${COULD_NOT_CHECK}` : "Reading the reserve accounts' balances…"}</p>}
            </div>
          </div>
          <div className="mt-6 rounded-[20px] bg-soft p-5">
            <p className="font-bold">What you attest</p>
            <p className="mt-2 text-[15px] leading-6">"I checked that customer balances total <span className="mono">{formatQor(owedQor)}</span> and <span className="mono">{formatFusd(owedFusd)}</span> under root <span className="mono break-all">{root.root.slice(0, 10)}…{root.root.slice(-6)}</span> for epoch {root.epoch}." It is not a financial audit.</p>
          </div>
          <SignedText
            parts={[["Plimsoll", "v1 · epoch"], ["Chain", "9800"], ["Contract", contract], ["Auditor", address ?? "connect QoreX to fill this in"], ["Epoch", root.epoch], ["Root", root.root], ["Totals hash", liabilitiesHash(owedQor, owedFusd)], ["Expires", "one hour after you sign"], ["Nonce", "chosen when you sign"]]}
            note="Plimsoll builds this text and checks it matches the contract's own copy before QoreX opens; if they differ, nothing is signed."
          />
          {precheck && <Notice tone="warn">{precheck}</Notice>}
          <button type="button" className="btn-primary mt-5" onClick={sign} disabled={Boolean(precheck) || busy}>{busy ? "Waiting for your signature in QoreX…" : `Sign epoch ${root.epoch} in QoreX`}</button>
        </section>
      )}

      {message && <Notice tone={message.tone}>{message.text}</Notice>}
      {signed && (
        <section aria-label="Published" className="mt-4">
          <button type="button" className="btn-quiet" onClick={() => save(`approval-epoch-${signed.epoch}.json`, signed.approval)}><Download size={16} aria-hidden /> Download again</button>
          <PublishTracker contract={contract} epoch={signed.epoch} since={signed.at} />
        </section>
      )}
    </div>
  );
}
