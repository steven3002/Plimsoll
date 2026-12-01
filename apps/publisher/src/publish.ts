import type { UnifiedAccount } from "@qorechain/sdk";
import {
  BaseError,
  ContractFunctionRevertedError,
  createPublicClient,
  createWalletClient,
  defineChain,
  http,
  isAddress,
  parseAbi,
  type Hex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";

import { NETWORK } from "./account.js";
import { ensureWindow, type WindowPlan } from "./window.js";

/** What the Auditor console writes after the auditor signs an epoch. */
export interface Approval {
  kind: "plimsoll-approval";
  version: 1;
  contract: `0x${string}`;
  epoch: string;
  root: Hex;
  liabQor: string;
  liabFusd: string;
  expiresAt: string;
  nonce: string;
  signature: Hex;
}

export const PLIMSOLL_ABI = parseAbi([
  "function epochCount() view returns (uint256)",
  "function publisher() view returns (address)",
  "function publishEpoch(uint256 epoch, bytes32 root, uint256 liabQor, uint256 liabFusd, uint256 expiresAt, uint256 nonce, bytes sig)",
  "event EpochPublished(uint256 indexed epoch, bytes32 root, bool solvent, uint256 ratioQorBps, uint256 ratioFusdBps)",
  "error NotPublisher()",
  "error WrongEpoch(uint256 expected, uint256 given)",
  "error NonceUsed(address signer, uint256 nonce)",
  "error Expired(uint256 expiresAt)",
  "error WrongAuditorKey()",
  "error BadSignature()",
  "error BadSignatureLength(uint256 length)",
  "error KeyNotRegistered()",
  "error PossessionNotProven()",
  "error PrecompileInactive(address precompile)",
]);

const WHOLE = /^(0|[1-9][0-9]*)$/;

export function parseApproval(value: unknown): Approval {
  const a = value as Partial<Approval> | null;
  if (!a || a.kind !== "plimsoll-approval" || a.version !== 1) throw new Error("This is not a Plimsoll approval file (version 1).");
  if (typeof a.contract !== "string" || !isAddress(a.contract)) throw new Error("The approval's contract address is malformed.");
  for (const f of ["epoch", "liabQor", "liabFusd", "expiresAt", "nonce"] as const) {
    if (typeof a[f] !== "string" || !WHOLE.test(a[f] as string)) throw new Error(`The approval's ${f} is not a whole number.`);
  }
  if (typeof a.root !== "string" || !/^0x[0-9a-fA-F]{64}$/.test(a.root)) throw new Error("The approval's root is malformed.");
  if (typeof a.signature !== "string" || a.signature.length !== 2 + 4627 * 2) throw new Error("The approval's signature is not a 4,627-byte ML-DSA-87 signature.");
  return a as Approval;
}

/** Plain-English reasons for the contract's refusals of publishEpoch. */
export function refusal(err: unknown): string {
  const revert = err instanceof BaseError ? err.walk((e) => e instanceof ContractFunctionRevertedError) : null;
  if (!(revert instanceof ContractFunctionRevertedError) || !revert.data) return err instanceof Error ? err.message : String(err);
  const args = (revert.data.args ?? []) as readonly unknown[];
  switch (revert.data.errorName) {
    case "WrongEpoch": return `Epoch ${args[0]} is next; this approval is for epoch ${args[1]}.`;
    case "WrongAuditorKey":
    case "BadSignature":
    case "BadSignatureLength": return "This epoch isn't signed by the registered auditor.";
    case "NotPublisher": return "Only the publisher bot named at deployment can publish epochs.";
    case "Expired": return "This approval has expired; ask the auditor to sign the epoch again.";
    case "NonceUsed": return "This approval's nonce was already used; ask the auditor to sign again.";
    case "KeyNotRegistered":
    case "PossessionNotProven": return "The auditor's account has no proven post-quantum key.";
    case "PrecompileInactive": return "QoreChain's post-quantum precompile is not active; nothing was published.";
    default: return `The contract refused the epoch (${revert.data.errorName}).`;
  }
}

const chain = defineChain({
  id: NETWORK.evmChainId,
  name: "QoreChain Testnet",
  nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 },
  rpcUrls: { default: { http: [NETWORK.evmRpc] } },
});

/**
 * Refuses an approval that names a contract other than the one this bot is configured for, or that has expired.
 * The contract address comes from the bot's own configuration, never from the file: the bot's scoped window is
 * opened for exactly this address.
 */
export function checkApproval(approval: Approval, plimsoll: string, nowSeconds = Math.floor(Date.now() / 1000)): void {
  if (!isAddress(plimsoll)) throw new Error("Set PLIMSOLL_ADDRESS in apps/publisher/.env to the Plimsoll contract this bot serves.");
  if (approval.contract.toLowerCase() !== plimsoll.toLowerCase()) {
    throw new Error(`This approval is for ${approval.contract}, but this bot only publishes to ${plimsoll}.`);
  }
  if (BigInt(nowSeconds) > BigInt(approval.expiresAt)) throw new Error("This approval has expired; ask the auditor to sign the epoch again.");
}

/** Checks the approval against the chain, keeps the bot's window open and scoped, and publishes the epoch. */
export async function publish(
  account: UnifiedAccount,
  approval: Approval,
  plan: Omit<WindowPlan, "target">,
  plimsoll: string,
  log = console.log,
) {
  checkApproval(approval, plimsoll);
  const client = createPublicClient({ chain, transport: http() });
  const wallet = createWalletClient({ chain, transport: http(), account: privateKeyToAccount(account.privateKey as Hex) });
  const address = plimsoll as `0x${string}`;
  const publisher = await client.readContract({ address, abi: PLIMSOLL_ABI, functionName: "publisher" });
  if (publisher.toLowerCase() !== account.evm.toLowerCase()) throw new Error(`This bot (${account.evm}) is not Plimsoll's publisher (${publisher}).`);
  const next = (await client.readContract({ address, abi: PLIMSOLL_ABI, functionName: "epochCount" })) + 1n;
  if (BigInt(approval.epoch) !== next) throw new Error(`Epoch ${next} is next; this approval is for epoch ${approval.epoch}.`);

  const args = [BigInt(approval.epoch), approval.root, BigInt(approval.liabQor), BigInt(approval.liabFusd), BigInt(approval.expiresAt), BigInt(approval.nonce), approval.signature] as const;
  try {
    await client.simulateContract({ address, abi: PLIMSOLL_ABI, functionName: "publishEpoch", args, account: wallet.account });
  } catch (err) {
    throw new Error(refusal(err));
  }
  const { opened, window } = await ensureWindow(account, { ...plan, target: address }, log);
  if (opened) log(`Opened window ${opened}: ${window.remainingBlocks} blocks, ${window.remainingTxs} transactions, ${window.remainingValue} uqor for fees, Plimsoll only.`);

  const hash = await wallet.writeContract({ address, abi: PLIMSOLL_ABI, functionName: "publishEpoch", args, gas: plan.gasPerTx, maxFeePerGas: plan.maxFeePerGas });
  const receipt = await client.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error(`The publish transaction ${hash} reverted.`);
  return { hash, receipt };
}
