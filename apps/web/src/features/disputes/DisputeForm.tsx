import { useConnectModal } from "@rainbow-me/rainbowkit";
import { detectQorex, signText } from "bowline";
import { useMemo, useState } from "react";
import type { Hex } from "viem";
import { useAccount, usePublicClient, useReadContract, useWriteContract } from "wagmi";

import { CHAIN_ID } from "../../chain/rest.js";
import { plimsollAbi } from "../../chain/generated/contracts.js";
import { explorerTx, OutLink, short } from "../../ui/Explorer.js";
import { Notice } from "../../ui/Notice.js";
import { SignedText } from "../../ui/SignedText.js";
import { TxSteps, type TxStep } from "../../ui/TxSteps.js";
import { COULD_NOT_CHECK, refusal } from "../../ui/refusals.js";
import { newNonce } from "../reserves/reserveText.js";
import { disputeText } from "./disputeText.js";

/** The dispute review: what is signed, what happens, what it costs; then signs and files it from the connected account. */
export function DisputeForm({ contract, epoch, leafHash, onBack }: { contract: `0x${string}`; epoch: bigint; leafHash: Hex; onBack?: () => void }) {
  const { address } = useAccount();
  const { openConnectModal } = useConnectModal();
  const client = usePublicClient({ chainId: CHAIN_ID });
  const write = useWriteContract();
  const already = useReadContract({
    address: contract,
    abi: plimsollAbi,
    functionName: "disputed",
    chainId: CHAIN_ID,
    args: [epoch, address ?? "0x0000000000000000000000000000000000000000"],
    query: { enabled: Boolean(address) },
  });
  const nonce = useMemo(() => newNonce(), []);
  const [step, setStep] = useState<TxStep>("review");
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: React.ReactNode } | null>(null);
  const canSign = detectQorex().canSignText;

  const precheck: string | null = !address
    ? "Connect your account in QoreX first."
    : already.isError ? COULD_NOT_CHECK
    : already.data === true ? `You've already disputed epoch ${epoch}.`
    : !canSign ? "Signing needs QoreX with text signing, on QoreChain testnet."
    : null;

  async function file() {
    setMessage(null);
    try {
      if (!address || !client) throw new Error("Connect your account in QoreX first.");
      setStep("checking");
      if (already.isError || already.data === undefined) throw new Error(COULD_NOT_CHECK);
      if (already.data) throw new Error(`You've already disputed epoch ${epoch}.`);
      if (!detectQorex().canSignText) throw new Error("Signing needs QoreX with text signing, on QoreChain testnet.");
      const text = disputeText(contract, address, epoch, leafHash, nonce);
      const onChain = await client.readContract({ address: contract, abi: plimsollAbi, functionName: "disputeText", args: [address, epoch, leafHash, nonce] });
      if (onChain !== text) throw new Error("The text to sign doesn't match the contract's; nothing was signed.");
      setStep("signing");
      const signed = await signText({ chainId: "qorechain-diana", signer: address, text });
      setStep("sending");
      const hash = await write.writeContractAsync({ address: contract, abi: plimsollAbi, functionName: "fileDispute", chainId: CHAIN_ID, args: [epoch, leafHash, nonce, signed.pqSignatureHex] });
      setStep("waiting");
      await client.waitForTransactionReceipt({ hash });
      setStep("done");
      setMessage({ tone: "ok", text: <>Dispute recorded for epoch {epoch.toString()} (transaction <OutLink href={explorerTx(hash)}><span className="mono">{short(hash, 8, 6)}</span></OutLink>). It now shows on the dashboard.</> });
      await already.refetch();
    } catch (err) {
      setStep("review");
      setMessage({ tone: "error", text: refusal(err, "dispute") });
    }
  }

  const busy = step !== "review" && step !== "done";
  return (
    <section className="card mt-6 p-5 sm:p-6" aria-labelledby="dispute-title">
      <h2 id="dispute-title" className="text-[22px] font-extrabold">Dispute epoch {epoch.toString()}</h2>
      <p className="mt-2 text-[15px] leading-6">You're about to sign and file a dispute for this entry, with your account's post-quantum key.</p>
      <SignedText
        parts={[["Plimsoll", "v1 · dispute"], ["Chain", "9800"], ["Contract", contract], ["Your account", address ?? "connect QoreX to fill this in"], ["Epoch", epoch.toString()], ["Your entry", leafHash], ["Nonce", nonce.toString()]]}
        note="Plimsoll builds this text and checks it matches the contract's own copy before QoreX opens; if they differ, nothing is signed."
      />
      <dl className="mt-4 grid gap-2 text-[15px] leading-6 sm:grid-cols-[9rem_1fr]">
        <dt className="font-bold">What happens</dt><dd>It is recorded on chain and counted on the dashboard. One dispute per account per epoch.</dd>
        <dt className="font-bold">What it costs</dt><dd>A small QOR fee for the transaction.</dd>
        <dt className="font-bold">What it doesn't do</dt><dd>It doesn't change the epoch or move any funds.</dd>
      </dl>
      {step !== "review" && <TxSteps step={step} />}
      {precheck && step === "review" && <Notice tone={already.data === true ? "info" : "warn"}>{precheck}</Notice>}
      {message && <Notice tone={message.tone}>{message.text}</Notice>}
      {step !== "done" && (
        <div className="mt-5 flex flex-wrap items-center gap-4">
          {!address
            ? <button type="button" className="btn-primary" onClick={openConnectModal}>Connect QoreX to dispute</button>
            : <button type="button" className="btn-primary" onClick={file} disabled={Boolean(precheck) || busy || already.data === undefined}>Sign and file dispute</button>}
          {onBack && !busy && <button type="button" className="link" onClick={onBack}>Back</button>}
        </div>
      )}
    </section>
  );
}
