import { fetchEvmWindow, openEvmWindowMsg, type UnifiedAccount } from "@qorechain/sdk";

import { broadcastNative, NETWORK } from "./account.js";

const WEI_PER_UQOR = 10n ** 12n;

/** The bot's window: Plimsoll only, a few transactions, and value for fees only (no transfers). */
export interface WindowPlan {
  target: `0x${string}`;
  blocks: bigint;
  maxTxs: bigint;
  /** Gas limit and fee cap one publish may use; the window's value is maxTxs times their product. */
  gasPerTx: bigint;
  maxFeePerGas: bigint;
}

export function feeCapUqor(plan: WindowPlan): bigint {
  const wei = plan.gasPerTx * plan.maxFeePerGas;
  return (wei + WEI_PER_UQOR - 1n) / WEI_PER_UQOR;
}

/** Why the current window can't take one more publish, or null when it can. */
export function renewalReason(
  w: Awaited<ReturnType<typeof fetchEvmWindow>>,
  plan: WindowPlan,
): string | null {
  if (!w.found) return "The publisher has no window yet; opening one.";
  const targets = w.allowedTargets.map((t) => t.toLowerCase());
  if (targets.length !== 1 || targets[0] !== plan.target.toLowerCase()) return "The publisher's window is not scoped to Plimsoll alone; opening a new one.";
  if (!w.live || w.remainingBlocks < 30n) return "The publisher's window has expired; opening a new one.";
  if (w.remainingTxs < 1n || w.remainingValue < feeCapUqor(plan)) return "The publisher's window is used up; opening a new one.";
  return null;
}

/**
 * Reads the bot's window and opens a new one, listing only Plimsoll, when it is missing, differently scoped,
 * expired or nearly used up. Opening advances the account's EVM nonce, so the caller reads the nonce afterwards.
 */
export async function ensureWindow(account: UnifiedAccount, plan: WindowPlan, log = console.log) {
  const current = await fetchEvmWindow({ rest: NETWORK.rest, address: account.cosmos });
  const reason = renewalReason(current, plan);
  if (!reason) return { opened: null, window: current };
  log(reason);
  const msg = openEvmWindowMsg({
    sender: account.cosmos,
    blocks: plan.blocks,
    maxTxs: plan.maxTxs,
    maxValue: (feeCapUqor(plan) * plan.maxTxs).toString(),
    allowedTargets: [plan.target],
  });
  const opened = await broadcastNative(account, "hybrid", [msg]);
  const window = await fetchEvmWindow({ rest: NETWORK.rest, address: account.cosmos });
  return { opened, window };
}
