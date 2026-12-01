import { describe, expect, it } from "vitest";

import { checkApproval, parseApproval, type Approval } from "../src/publish.js";
import { feeCapUqor, renewalReason, type WindowPlan } from "../src/window.js";

const PLIMSOLL = "0x36e23f5489b8990344055F4e6C5BcB8DBC66Ac00";
const OTHER = "0x000000000000000000000000000000000000dEaD";
const approval: Approval = {
  kind: "plimsoll-approval",
  version: 1,
  contract: PLIMSOLL,
  epoch: "1",
  root: `0x${"11".repeat(32)}`,
  liabQor: "0",
  liabFusd: "0",
  expiresAt: "2000",
  nonce: "7",
  signature: `0x${"00".repeat(4627)}`,
};

describe("checkApproval", () => {
  it("accepts an approval for the configured contract up to its last second", () => {
    expect(() => checkApproval(approval, PLIMSOLL, 1000)).not.toThrow();
    expect(() => checkApproval(approval, PLIMSOLL.toLowerCase(), 2000)).not.toThrow();
  });

  it("refuses an approval that names another contract, so the window is never opened for it", () => {
    expect(() => checkApproval({ ...approval, contract: OTHER }, PLIMSOLL, 1000)).toThrow(/only publishes to/);
  });

  it("refuses an expired approval", () => {
    expect(() => checkApproval(approval, PLIMSOLL, 2001)).toThrow(/expired/);
  });

  it("refuses to run without its own contract address", () => {
    expect(() => checkApproval(approval, "", 1000)).toThrow(/PLIMSOLL_ADDRESS/);
    expect(() => checkApproval(approval, "not-an-address", 1000)).toThrow(/PLIMSOLL_ADDRESS/);
  });
});

describe("parseApproval", () => {
  it("accepts a complete approval and refuses one without an expiry or with a short signature", () => {
    expect(parseApproval(JSON.parse(JSON.stringify(approval)))).toEqual(approval);
    const { expiresAt: _drop, ...noExpiry } = approval;
    expect(() => parseApproval(noExpiry)).toThrow(/expiresAt/);
    expect(() => parseApproval({ ...approval, signature: "0x00" })).toThrow(/4,627-byte/);
    expect(() => parseApproval({ ...approval, expiresAt: "-1" })).toThrow(/expiresAt/);
  });
});

describe("the bot's window", () => {
  const plan: WindowPlan = { target: PLIMSOLL, blocks: 17280n, maxTxs: 5n, gasPerTx: 1_500_000n, maxFeePerGas: 250n * 10n ** 9n };
  const live = { found: true, live: true, openedHeight: 1n, expiryHeight: 20000n, maxTxs: 5n, usedTxs: 0n, maxValue: 1_875_000n, usedValue: 0n, remainingBlocks: 17000n, remainingTxs: 5n, remainingValue: 1_875_000n, nativeOnly: false, allowedTargets: [PLIMSOLL.toLowerCase()] };

  it("prices each publish at gas times fee cap, rounded up to uqor", () => {
    expect(feeCapUqor(plan)).toBe(375_000n);
  });

  it("keeps a live window that lists only Plimsoll", () => {
    expect(renewalReason(live, plan)).toBeNull();
  });

  it("opens a new window when it is missing, expired, used up, or lists any other target", () => {
    expect(renewalReason({ ...live, found: false }, plan)).toMatch(/no window yet/);
    expect(renewalReason({ ...live, live: false }, plan)).toMatch(/expired/);
    expect(renewalReason({ ...live, remainingBlocks: 10n }, plan)).toMatch(/expired/);
    expect(renewalReason({ ...live, remainingTxs: 0n }, plan)).toMatch(/used up/);
    expect(renewalReason({ ...live, remainingValue: 374_999n }, plan)).toMatch(/used up/);
    expect(renewalReason({ ...live, allowedTargets: [] }, plan)).toMatch(/not scoped/);
    expect(renewalReason({ ...live, allowedTargets: [PLIMSOLL.toLowerCase(), OTHER.toLowerCase()] }, plan)).toMatch(/not scoped/);
    expect(renewalReason({ ...live, allowedTargets: [OTHER.toLowerCase()] }, plan)).toMatch(/not scoped/);
  });
});
