import { describe, expect, it } from "vitest";

import vectors from "../../contracts/test/vectors/texts.json";
import { epochText, liabilitiesHash } from "../src/features/auditor/epochText.js";
import { disputeText } from "../src/features/disputes/disputeText.js";
import { newNonce, reserveText } from "../src/features/reserves/reserveText.js";

describe("signed texts match the vectors shared with the contract tests", () => {
  it.each(vectors.reserve)("reserve text for $reserve", (v) => {
    expect(reserveText(v.contract, v.reserve, v.exchangeId, BigInt(v.nonce))).toBe(v.text);
  });

  it.each(vectors.epoch)("epoch text for epoch $epoch", (v) => {
    expect(liabilitiesHash(BigInt(v.liabQor), BigInt(v.liabFusd))).toBe(v.liabilitiesHash);
    expect(epochText(v.contract, BigInt(v.epoch), v.root as `0x${string}`, BigInt(v.liabQor), BigInt(v.liabFusd), BigInt(v.nonce))).toBe(v.text);
  });

  it.each(vectors.dispute)("dispute text for epoch $epoch", (v) => {
    expect(disputeText(v.contract, BigInt(v.epoch), v.leafHash as `0x${string}`, BigInt(v.nonce))).toBe(v.text);
  });

  it("draws fresh 64-bit nonces", () => {
    const a = newNonce();
    expect(a).toBeGreaterThanOrEqual(0n);
    expect(a < 2n ** 64n).toBe(true);
    expect(newNonce()).not.toBe(a);
  });
});
