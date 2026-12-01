import { describe, expect, it } from "vitest";

import vectors from "../../contracts/test/vectors/texts.json";
import { epochText, liabilitiesHash } from "../src/features/auditor/epochText.js";
import { disputeText } from "../src/features/disputes/disputeText.js";
import { expiresIn, newNonce, reserveText } from "../src/features/reserves/reserveText.js";

describe("signed texts match the vectors shared with the contract tests", () => {
  it.each(vectors.reserve)("reserve text for $reserve", (v) => {
    expect(reserveText(v.contract, v.reserve, v.exchangeId, BigInt(v.expiresAt), BigInt(v.nonce))).toBe(v.text);
  });

  it.each(vectors.epoch)("epoch text for epoch $epoch", (v) => {
    expect(liabilitiesHash(BigInt(v.liabQor), BigInt(v.liabFusd))).toBe(v.liabilitiesHash);
    expect(epochText(v.contract, v.auditor, BigInt(v.epoch), v.root as `0x${string}`, BigInt(v.liabQor), BigInt(v.liabFusd), BigInt(v.expiresAt), BigInt(v.nonce))).toBe(v.text);
  });

  it.each(vectors.dispute)("dispute text for epoch $epoch", (v) => {
    expect(disputeText(v.contract, v.account, BigInt(v.epoch), v.leafHash as `0x${string}`, BigInt(v.nonce))).toBe(v.text);
  });

  it("sets an expiry a given number of seconds from now", () => {
    const before = BigInt(Math.floor(Date.now() / 1000));
    const at = expiresIn(3600);
    expect(at >= before + 3600n && at <= before + 3602n).toBe(true);
  });

  it("draws fresh 64-bit nonces", () => {
    const a = newNonce();
    expect(a).toBeGreaterThanOrEqual(0n);
    expect(a < 2n ** 64n).toBe(true);
    expect(newNonce()).not.toBe(a);
  });
});
