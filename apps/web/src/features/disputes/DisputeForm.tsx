import { detectQorex, signText } from "bowline";
import { useState } from "react";
import type { Hex } from "viem";
import { useAccount, usePublicClient, useReadContract, useWriteContract } from "wagmi";

import { CHAIN_ID } from "../../chain/rest.js";
import { plimsollAbi } from "../../chain/generated/contracts.js";
import { Notice } from "../../ui/Notice.js";
import { COULD_NOT_CHECK, refusal } from "../../ui/refusals.js";
import { newNonce } from "../reserves/reserveText.js";
import { disputeText } from "./disputeText.js";

/** Signs the dispute text for one entry and files it from the connected account. */
export function DisputeForm({ contract, epoch, leafHash }: { contract: `0x${string}`; epoch: bigint; leafHash: Hex }) {
  const { address } = useAccount();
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
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  async function file() {
    setMessage(null);
    try {
      if (!address || !client) throw new Error("Connect your account in QoreX first.");
      if (already.isError || already.data === undefined) throw new Error(COULD_NOT_CHECK);
      if (already.data) throw new Error(`You've already disputed epoch ${epoch}.`);
      if (!detectQorex().canSignText) throw new Error("Signing needs QoreX with text signing, on QoreChain testnet.");
      const nonce = newNonce();
      const text = disputeText(contract, address, epoch, leafHash, nonce);
      const onChain = await client.readContract({ address: contract, abi: plimsollAbi, functionName: "disputeText", args: [address, epoch, leafHash, nonce] });
      if (onChain !== text) throw new Error("The text to sign doesn't match the contract's; nothing was signed.");
      const signed = await signText({ chainId: "qorechain-diana", signer: address, text });
      const hash = await write.writeContractAsync({ address: contract, abi: plimsollAbi, functionName: "fileDispute", chainId: CHAIN_ID, args: [epoch, leafHash, nonce, signed.pqSignatureHex] });
      await client.waitForTransactionReceipt({ hash });
      setMessage({ tone: "ok", text: `Dispute recorded on chain for epoch ${epoch} (transaction ${hash}).` });
      await already.refetch();
    } catch (err) {
      setMessage({ tone: "error", text: refusal(err, "dispute") });
    }
  }

  return (
    <div className="card">
      <h2>Dispute this entry</h2>
      <p>If your balance is missing or wrong, sign a dispute with your post-quantum key. It is recorded on chain and counted on the dashboard. One dispute per account per epoch.</p>
      <button type="button" onClick={file} disabled={!address || write.isPending || already.data === undefined}>{address ? `Dispute epoch ${epoch}` : "Connect to dispute"}</button>
      {message && <Notice tone={message.tone}>{message.text}</Notice>}
    </div>
  );
}
