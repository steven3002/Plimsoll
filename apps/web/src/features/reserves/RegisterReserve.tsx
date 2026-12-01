import { detectQorex, keyStatus, signText } from "bowline";
import { useState } from "react";
import { getAddress, isAddress, type Hex } from "viem";
import { useAccount, usePublicClient, useReadContracts, useWriteContract } from "wagmi";

import { CHAIN_ID } from "../../chain/rest.js";
import { plimsollAbi } from "../../chain/generated/contracts.js";
import { AddressFull } from "../../ui/AddressFull.js";
import { Notice } from "../../ui/Notice.js";
import { COULD_NOT_CHECK, refusal } from "../../ui/refusals.js";
import { failedReads } from "../dashboard/epochStats.js";
import { expiresIn, newNonce, reserveText } from "./reserveText.js";

const APPROVAL_TTL_SECONDS = 24 * 60 * 60;

interface ReserveApproval {
  kind: "plimsoll-reserve-approval";
  version: 1;
  contract: string;
  reserve: string;
  expiresAt: string;
  nonce: string;
  signature: Hex;
}

function parseReserveApproval(text: string): ReserveApproval {
  const a = JSON.parse(text) as Partial<ReserveApproval>;
  if (a.kind !== "plimsoll-reserve-approval" || a.version !== 1) throw new Error("This is not a Plimsoll reserve approval.");
  if (!isAddress(a.contract ?? "") || !isAddress(a.reserve ?? "")) throw new Error("The approval's addresses are malformed.");
  if (!/^[0-9]{1,20}$/.test(a.expiresAt ?? "") || !/^[0-9]+$/.test(a.nonce ?? "") || !/^0x[0-9a-fA-F]{9254}$/.test(a.signature ?? "")) throw new Error("The approval's nonce or signature is malformed.");
  return a as ReserveApproval;
}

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
  const [message, setMessage] = useState<{ tone: "ok" | "error" | "info"; text: string } | null>(null);
  const write = useWriteContract();

  async function sign() {
    setMessage(null);
    try {
      if (unreadable) throw new Error(COULD_NOT_CHECK);
      if (!address || !client || exchangeId === undefined) throw new Error("Connect the reserve account first.");
      if (!detectQorex().canSignText) throw new Error("Signing needs QoreX with text signing, on QoreChain testnet.");
      const status = await keyStatus(client, address);
      if (!status.registered || !status.possessionProven) throw new Error("This reserve account has no proven post-quantum key yet. Send one transaction from QoreX first.");
      const nonce = newNonce();
      const expiresAt = expiresIn(APPROVAL_TTL_SECONDS);
      const text = reserveText(contract, address, exchangeId, expiresAt, nonce);
      const onChain = await client.readContract({ address: contract, abi: plimsollAbi, functionName: "reserveText", args: [address, expiresAt, nonce] });
      if (onChain !== text) throw new Error("The text to sign doesn't match the contract's; nothing was signed.");
      const signed = await signText({ chainId: "qorechain-diana", signer: address, text });
      setApproval({ kind: "plimsoll-reserve-approval", version: 1, contract: contract.toLowerCase(), reserve: getAddress(address), expiresAt: expiresAt.toString(), nonce: nonce.toString(), signature: signed.pqSignatureHex });
      setMessage({ tone: "ok", text: "Signed. Send this approval to the exchange admin within 24 hours; after that it expires." });
    } catch (err) {
      setMessage({ tone: "error", text: refusal(err, "reserve") });
    }
  }

  async function submit() {
    setMessage(null);
    try {
      const a = parseReserveApproval(pasted);
      if (a.contract.toLowerCase() !== contract.toLowerCase()) throw new Error("This approval is for a different Plimsoll contract.");
      if (BigInt(a.expiresAt) < BigInt(Math.floor(Date.now() / 1000))) throw new Error("This approval has expired. Ask the reserve account to sign again.");
      if (unreadable) throw new Error(COULD_NOT_CHECK);
      if (admin && address?.toLowerCase() !== admin.toLowerCase()) throw new Error("Only the exchange admin who deployed Plimsoll can add reserves. Connect that account.");
      const hash = await write.writeContractAsync({ address: contract, abi: plimsollAbi, functionName: "addReserve", chainId: CHAIN_ID, args: [a.reserve as `0x${string}`, BigInt(a.expiresAt), BigInt(a.nonce), a.signature] });
      await client?.waitForTransactionReceipt({ hash });
      setMessage({ tone: "ok", text: `Reserve added (transaction ${hash}).` });
      await reads.refetch();
    } catch (err) {
      setMessage({ tone: "error", text: refusal(err, "reserve") });
    }
  }

  return (
    <section>
      <h1>Reserve accounts</h1>
      <p>A reserve counts only after it proves, with its own post-quantum key, that it belongs to <b>{exchangeId ?? "…"}</b>. At most 20.</p>
      <h2>Registered ({unreadable ? "not checked" : reserves?.length ?? 0})</h2>
      {unreadable && <Notice tone="error">{COULD_NOT_CHECK}</Notice>}
      <ul className="plain">{reserves?.map((r) => <li key={r}><AddressFull address={r} /></li>)}</ul>

      <h2>1. Reserve account: sign</h2>
      <p>Connect the reserve account in QoreX and sign the statement that it belongs to the exchange.</p>
      <button type="button" onClick={sign} disabled={!address || unreadable}>Sign as {address ? "this reserve" : "…"}</button>
      {approval && (
        <>
          <textarea readOnly rows={4} value={JSON.stringify(approval)} aria-label="Reserve approval" />
          <button type="button" onClick={() => navigator.clipboard.writeText(JSON.stringify(approval))}>Copy approval</button>
        </>
      )}

      <h2>2. Exchange admin: submit</h2>
      <p>Paste a reserve's approval, then submit it from the admin account{admin ? <> (<AddressFull address={admin} />)</> : null}.</p>
      <textarea rows={4} value={pasted} onChange={(e) => setPasted(e.target.value)} aria-label="Paste a reserve approval" />
      <button type="button" onClick={submit} disabled={!pasted || write.isPending || unreadable}>Add reserve</button>
      {message && <Notice tone={message.tone}>{message.text}</Notice>}
    </section>
  );
}
