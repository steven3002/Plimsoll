import { describe, expect, it } from "vitest";

import { epochView, formatBps, formatFusd, formatQor, shortfalls, statusLine, type EpochTuple } from "../src/features/dashboard/epochStats.js";

const ROOT = `0x${"ab".repeat(32)}` as const;
const tuple = (over: Partial<Record<number, unknown>> = {}): EpochTuple => {
  const base: unknown[] = [ROOT, 250_000_000n, 1_200_000_000n, 400_000_000n, 1_200_000_000n, 16_000n, 10_000n, 7_500n, 2_500n, true, 1_764_500_000n];
  for (const [i, v] of Object.entries(over)) base[Number(i)] = v;
  return base as unknown as EpochTuple;
};

describe("epoch statistics", () => {
  it("reads the contract's tuple in field order", () => {
    const e = epochView(3n, tuple(), 2n);
    expect(e).toMatchObject({ epoch: 3n, root: ROOT, liabQor: 250_000_000n, resQor: 400_000_000n, ratioQorBps: 16_000n, pqShareFusdBps: 2_500n, solvent: true, disputes: 2n });
    expect(e.publishedAt.toISOString()).toBe("2025-11-30T10:53:20.000Z");
  });

  it("formats ratios, the quantum-protected share and amounts", () => {
    expect(formatBps(16_000n)).toBe("160.00%");
    expect(formatBps(9_990n)).toBe("99.90%");
    expect(formatBps(7_505n)).toBe("75.05%");
    expect(formatBps(0n)).toBe("0.00%");
    expect(formatQor(601_000n)).toBe("0.601 QOR");
    expect(formatQor(1_234_000_000n)).toBe("1,234 QOR");
    expect(formatFusd(120_000_001n)).toBe("120.000001 fUSD");
  });

  it("names each asset in shortfall", () => {
    expect(shortfalls(epochView(1n, tuple(), 0n))).toEqual([]);
    const qorShort = epochView(2n, tuple({ 3: 100n, 9: false }), 0n);
    expect(shortfalls(qorShort)).toEqual(["QOR"]);
    expect(statusLine(qorShort)).toBe("Epoch 2: SHORTFALL in QOR. Reserves don't cover what customers are owed.");
    const both = epochView(4n, tuple({ 3: 0n, 4: 0n, 9: false }), 0n);
    expect(statusLine(both)).toBe("Epoch 4: SHORTFALL in QOR and fUSD. Reserves don't cover what customers are owed.");
    expect(statusLine(epochView(1n, tuple(), 0n))).toBe("Epoch 1: SOLVENT. Reserves cover every asset's liabilities.");
  });
});
