import { detectQorex, signText } from "bowline";
import { useState } from "react";
import type { Hex } from "viem";
import { useAccount, usePublicClient, useReadContracts } from "wagmi";

import { CHAIN_ID } from "../../chain/rest.js";
import { plimsollAbi } from "../../chain/generated/contracts.js";
import { AddressFull } from "../../ui/AddressFull.js";
import { Notice } from "../../ui/Notice.js";
import { COULD_NOT_CHECK, refusal } from "../../ui/refusals.js";
import { failedReads, formatFusd, formatQor, nextEpochProblem } from "../dashboard/epochStats.js";
import { expiresIn, newNonce } from "../reserves/reserveText.js";

const APPROVAL_TTL_SECONDS = 60 * 60;
import { epochText } from "./epochText.js";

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
    ],
  });
  const unreadable = !reads.isLoading && (Boolean(reads.error) || failedReads(reads.data));
  const [auditor, epochCount] = unreadable ? [undefined, undefined] : ((reads.data ?? []).map((r) => r.result) as [string?, bigint?]);
  const [root, setRoot] = useState<RootFile | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error" | "warn"; text: string } | null>(null);

  async function open(file: File | undefined) {
    setMessage(null);
    setRoot(null);
    if (!file) return;
    try {
      const r = parseRootFile(await file.text());
      if (r.contract.toLowerCase() !== contract.toLowerCase()) throw new Error("This root.json is for a different Plimsoll contract.");
      setRoot(r);
      const problem = nextEpochProblem(epochCount, BigInt(r.epoch));
      if (problem) setMessage({ tone: "warn", text: problem });
    } catch (err) {
      setMessage({ tone: "error", text: err instanceof Error ? err.message : String(err) });
    }
  }

  async function sign() {
    setMessage(null);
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
      const signed = await signText({ chainId: "qorechain-diana", signer: address, text });
      const approval = { kind: "plimsoll-approval", version: 1, contract: root.contract, epoch: root.epoch, root: root.root, liabQor: root.liabQor, liabFusd: root.liabFusd, expiresAt: expiresAt.toString(), nonce: nonce.toString(), signature: signed.pqSignatureHex };
      save(`approval-epoch-${root.epoch}.json`, approval);
      setMessage({ tone: "ok", text: `Signed epoch ${root.epoch}. Hand approval-epoch-${root.epoch}.json to the publisher bot within the hour: it expires after that.` });
    } catch (err) {
      setMessage({ tone: "error", text: refusal(err, "epoch") });
    }
  }

  return (
    <section>
      <h1>Auditor console</h1>
      <p>Check the exchange's totals for the next epoch, then sign them with your post-quantum key. The publisher bot can submit only what you sign.</p>
      <p>Registered auditor: {auditor ? <AddressFull address={auditor} /> : "…"}. Next epoch: {epochCount !== undefined ? (epochCount + 1n).toString() : unreadable ? "not checked" : "…"}.</p>
      {unreadable && <Notice tone="error">{COULD_NOT_CHECK} Nothing can be signed until the next epoch is known.</Notice>}
      <label className="file">Open root.json <input type="file" accept="application/json,.json" onChange={(e) => open(e.target.files?.[0])} /></label>
      {root && (
        <table>
          <tbody>
            <tr><th>Epoch</th><td>{root.epoch}</td></tr>
            <tr><th>Customers</th><td>{root.customers}</td></tr>
            <tr><th>Owed in QOR</th><td>{formatQor(BigInt(root.liabQor))}</td></tr>
            <tr><th>Owed in fUSD</th><td>{formatFusd(BigInt(root.liabFusd))}</td></tr>
            <tr><th>Merkle-sum root</th><td><code className="wrap">{root.root}</code></td></tr>
          </tbody>
        </table>
      )}
      <button type="button" onClick={sign} disabled={!root || !address || nextEpochProblem(epochCount, BigInt(root.epoch)) !== null}>Sign epoch {root?.epoch ?? ""}</button>
      {message && <Notice tone={message.tone}>{message.text}</Notice>}
    </section>
  );
}
