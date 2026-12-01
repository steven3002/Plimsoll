import { detectQorex, keyStatus, signText } from "bowline";
import { useQuery } from "@tanstack/react-query";
import { CircleCheck, CircleX, Copy, Download, RefreshCw } from "lucide-react";
import { useMemo, useState } from "react";
import { getAddress } from "viem";
import { useAccount, usePublicClient, useReadContracts } from "wagmi";

import { WalletButton } from "../../app/WalletButton.js";
import { CHAIN_ID } from "../../chain/rest.js";
import { plimsollAbi } from "../../chain/generated/contracts.js";
import { AddressFull } from "../../ui/AddressFull.js";
import { Notice } from "../../ui/Notice.js";
import { SignedText } from "../../ui/SignedText.js";
import { TxSteps, type TxStep } from "../../ui/TxSteps.js";
import { COULD_NOT_CHECK, refusal } from "../../ui/refusals.js";
import { failedReads } from "../dashboard/epochStats.js";
import { expiresIn, newNonce, reserveText } from "./reserveText.js";

const APPROVAL_TTL_SECONDS = 24 * 60 * 60;

/** `/reserves/sign`: the reserve account signs that it belongs to the exchange, and hands the approval file to the admin. */
export function SignReserve({ contract }: { contract: `0x${string}` }) {
  const { address } = useAccount();
  const client = usePublicClient({ chainId: CHAIN_ID });
  const reads = useReadContracts({
    contracts: [
      { address: contract, abi: plimsollAbi, functionName: "exchangeId", chainId: CHAIN_ID },
      { address: contract, abi: plimsollAbi, functionName: "reserves", chainId: CHAIN_ID },
    ],
  });
  const unreadable = !reads.isLoading && (Boolean(reads.error) || failedReads(reads.data));
  const [exchangeId, reserves] = (reads.data ?? []).map((r) => r.result) as [string?, (readonly string[])?];
  const key = useQuery({ queryKey: ["plimsoll-key", address], queryFn: () => keyStatus(client!, address!), enabled: Boolean(client && address), retry: 1 });
  const proven = key.data ? key.data.registered && key.data.possessionProven : undefined;
  const already = Boolean(address && reserves?.some((r) => r.toLowerCase() === address.toLowerCase()));
  const [step, setStep] = useState<TxStep>("review");
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [approval, setApproval] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const previewNonce = useMemo(() => newNonce(), []);

  const precheck = !address ? "Connect the reserve account first."
    : unreadable || key.isError ? COULD_NOT_CHECK
    : already ? "This account is already a registered reserve."
    : proven === false ? "This reserve account has no proven post-quantum key yet. Send one transaction from QoreX first."
    : !detectQorex().canSignText ? "Signing needs QoreX with text signing, on QoreChain testnet."
    : null;

  async function sign() {
    setMessage(null);
    try {
      if (unreadable) throw new Error(COULD_NOT_CHECK);
      if (!address || !client || exchangeId === undefined) throw new Error("Connect the reserve account first.");
      setStep("checking");
      if (!detectQorex().canSignText) throw new Error("Signing needs QoreX with text signing, on QoreChain testnet.");
      const status = await keyStatus(client, address);
      if (!status.registered || !status.possessionProven) throw new Error("This reserve account has no proven post-quantum key yet. Send one transaction from QoreX first.");
      const nonce = previewNonce;
      const expiresAt = expiresIn(APPROVAL_TTL_SECONDS);
      const text = reserveText(contract, address, exchangeId, expiresAt, nonce);
      const onChain = await client.readContract({ address: contract, abi: plimsollAbi, functionName: "reserveText", args: [address, expiresAt, nonce] });
      if (onChain !== text) throw new Error("The text to sign doesn't match the contract's; nothing was signed.");
      setStep("signing");
      const signed = await signText({ chainId: "qorechain-diana", signer: address, text });
      setApproval(JSON.stringify({ kind: "plimsoll-reserve-approval", version: 1, contract: contract.toLowerCase(), reserve: getAddress(address), expiresAt: expiresAt.toString(), nonce: nonce.toString(), signature: signed.pqSignatureHex }));
      setStep("done");
      setMessage({ tone: "ok", text: "Signed. Send this approval to the exchange admin within 24 hours; after that it expires." });
    } catch (err) {
      setStep("review");
      setMessage({ tone: "error", text: refusal(err, "reserve") });
    }
  }

  function download() {
    if (!approval || !address) return;
    const url = URL.createObjectURL(new Blob([`${approval}\n`], { type: "application/json" }));
    Object.assign(document.createElement("a"), { href: url, download: `reserve-approval-${getAddress(address).slice(0, 10)}.json` }).click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="wrap-page max-w-[820px]">
      <p className="eyebrow">For operators · reserve account</p>
      <h1 className="h-page mt-3">Confirm this account belongs to {exchangeId ?? "the exchange"}</h1>
      <p className="mt-3 text-[17px] leading-7 text-muted">This is a signed statement, not a transaction: it moves no funds and costs nothing.</p>

      <div className="mt-6 rounded-[20px] bg-soft p-5">
        <p className="label">Your account</p>
        {address ? (
          <div className="mt-2 space-y-2">
            <AddressFull address={address} />
            <p className="flex items-center gap-1.5 text-[15px] font-semibold">
              {proven === undefined ? <span className="text-muted">Checking your post-quantum key…</span>
                : proven ? <><CircleCheck size={18} aria-hidden className="text-ok" /> Post-quantum key registered and proven</>
                : <><CircleX size={18} aria-hidden className="text-bad" /> No proven post-quantum key</>}
            </p>
          </div>
        ) : <div className="mt-3"><WalletButton /></div>}
      </div>

      {step !== "done" && (
        <>
          <SignedText
            parts={[["Plimsoll", "v1 · reserve"], ["Chain", "9800"], ["Contract", contract], ["Reserve", address ?? "connect QoreX to fill this in"], ["Exchange", exchangeId ?? "…"], ["Expires", "24 hours after you sign"], ["Nonce", previewNonce.toString()]]}
            note="Plimsoll builds this text and checks it matches the contract's own copy before QoreX opens; if they differ, nothing is signed."
          />
          {precheck && address && <Notice tone={already ? "info" : "warn"} action={precheck === COULD_NOT_CHECK ? <button type="button" className="btn-dark" onClick={() => { void reads.refetch(); void key.refetch(); }}><RefreshCw size={16} aria-hidden /> Try again</button> : undefined}>{precheck}</Notice>}
          {step !== "review" && <TxSteps step={step} signOnly />}
          <button type="button" className="btn-primary mt-5" onClick={sign} disabled={Boolean(precheck) || step !== "review"}>Sign ownership statement in QoreX</button>
        </>
      )}
      {message && <Notice tone={message.tone}>{message.text}</Notice>}
      {approval && (
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" className="btn-primary" onClick={download}><Download size={18} aria-hidden /> Download approval file</button>
          <button type="button" className="btn-quiet" onClick={() => navigator.clipboard.writeText(approval).then(() => setCopied(true))}><Copy size={18} aria-hidden /> {copied ? "Copied" : "Copy"}</button>
        </div>
      )}
    </div>
  );
}
