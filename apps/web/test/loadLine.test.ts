import { describe, expect, it } from "vitest";

import { epochView, type EpochTuple } from "../src/features/dashboard/epochStats.js";
import { assetLines, coverText, epochSentence, formatUtc, geometry, percentFloor, ratioBps, shortBy } from "../src/features/dashboard/loadLine.js";

// Epoch 3 as read from the chain on 1 Dec 2026: QOR 0.55 held against 0.601 owed, fUSD 1,000 against 750.
const ROOT = "0xbe34b1b95ac2635bbf6e8ebd8f8b759b44b9238660f1b636747d86a669211df3";
const epoch3 = epochView(3n, [ROOT, 601_000n, 750_000_000n, 550_000n, 1_000_000_000n, 9_151n, 13_333n, 10_000n, 10_000n, false, 1_796_128_874n] as unknown as EpochTuple, 0n);

describe("the load-line bar is drawn honestly", () => {
  it("puts water (owed) and the line (held) on one track that starts at 0 and is as long as the larger amount", () => {
    expect(geometry(15_000_000n, 601_000n)).toMatchObject({ overload: false, linePct: 100, waterPct: 4.0066 });
    const short = geometry(550_000n, 601_000n);
    expect(short).toMatchObject({ overload: true, waterPct: 100 });
    expect(short.linePct).toBeCloseTo(91.514, 3);
  });

  it("draws nothing owed, and nothing at all, without a ratio", () => {
    expect(geometry(1_000n, 0n)).toMatchObject({ nothingOwed: true, overload: false, waterPct: 0, linePct: 100, empty: false });
    expect(geometry(0n, 0n)).toMatchObject({ empty: true, nothingOwed: true });
  });

  it("rounds every ratio down, so a shortfall never reads as covered", () => {
    expect(percentFloor(9_999n)).toBe("99.9%");
    expect(percentFloor(9_151n)).toBe("91.5%");
    expect(percentFloor(10_000n)).toBe("100%");
    expect(percentFloor(13_333n)).toBe("133.3%");
    expect(percentFloor(19_999n)).toBe("199.9%");
    expect(percentFloor(34_109n)).toBe("341%");
    expect(percentFloor(249_584n)).toBe("2,495%");
    expect(ratioBps(599_999n, 600_000n)).toBe(9_999n);
    expect(ratioBps(5n, 0n)).toBeNull();
  });

  it("never shows the contract's 10,000 bps for zero liabilities as 100%", () => {
    expect(coverText({ asset: "fUSD", held: 1_000n, owed: 0n, ratioBps: 10_000n })).toBe("Nothing owed in fUSD");
    expect(coverText({ asset: "fUSD", held: 0n, owed: 0n, ratioBps: 10_000n })).toBe("Nothing held or owed in fUSD");
    expect(coverText({ asset: "QOR", held: 550_000n, owed: 601_000n, ratioBps: 9_151n })).toBe("covered 91.5%");
  });

  it("names how much is short", () => {
    expect(shortBy(550_000n, 601_000n)).toBe(51_000n);
    expect(shortBy(601_000n, 601_000n)).toBeNull();
  });

  it("keeps the assets in a fixed order and describes the epoch in one sentence", () => {
    expect(assetLines(epoch3).map((l) => l.asset)).toEqual(["QOR", "fUSD"]);
    expect(formatUtc(epoch3.publishedAt)).toBe("1 Dec 2026, 12:41 UTC");
    expect(epochSentence(epoch3)).toBe(
      "Epoch 3, published 1 Dec 2026, 12:41 UTC: QOR reserves of 0.55 QOR are short of the 0.601 QOR owed by 0.051 QOR (91.5%); " +
        "fUSD reserves of 1,000 fUSD cover the 750 fUSD owed to customers (133.3%). Shortfall in QOR.",
    );
  });
});
