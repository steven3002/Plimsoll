import { describe, expect, it } from "vitest";

import {
  ageSeconds, declaresNothingOwed, epochNote, epochView, failedReads, formatAge, isStale, liveShortfalls, nextEpochProblem,
  STALE_AFTER_SECONDS, type EpochTuple,
} from "../src/features/dashboard/epochStats.js";

const ROOT = `0x${"ab".repeat(32)}` as const;
const PUBLISHED = 1_764_500_000n;
const view = (liabQor = 250_000_000n, liabFusd = 1_200_000_000n) =>
  epochView(3n, [ROOT, liabQor, liabFusd, 400_000_000n, 1_200_000_000n, 16_000n, 10_000n, 7_500n, 2_500n, true, PUBLISHED] as unknown as EpochTuple, 0n);
const at = (secondsAfter: number) => (Number(PUBLISHED) + secondsAfter) * 1000;

describe("a stale epoch is never shown as current", () => {
  it("measures the age of the latest epoch", () => {
    expect(ageSeconds(view(), at(90))).toBe(90);
    expect(ageSeconds(view(), at(-5))).toBe(0);
  });

  it("calls an epoch stale only after 24 hours", () => {
    expect(STALE_AFTER_SECONDS).toBe(86_400);
    expect(isStale(view(), at(86_400))).toBe(false);
    expect(isStale(view(), at(86_401))).toBe(true);
  });

  it("describes ages in plain words", () => {
    expect(formatAge(5)).toBe("less than a minute");
    expect(formatAge(60)).toBe("1 minute");
    expect(formatAge(3599)).toBe("59 minutes");
    expect(formatAge(7200)).toBe("2 hours");
    expect(formatAge(86_400)).toBe("1 day");
    expect(formatAge(3 * 86_400 + 5)).toBe("3 days");
  });
});

describe("reserves that moved after publishing", () => {
  it("names the asset whose reserves right now are below the latest epoch's liabilities", () => {
    const e = view();
    expect(liveShortfalls(e, { qor: 250_000_000n, fusd: 1_200_000_000n })).toEqual([]);
    expect(liveShortfalls(e, { qor: 249_999_999n, fusd: 1_200_000_000n })).toEqual(["QOR"]);
    expect(liveShortfalls(e, { qor: 0n, fusd: 0n })).toEqual(["QOR", "fUSD"]);
  });

  it("notes an epoch that declares nothing owed", () => {
    expect(declaresNothingOwed(view(0n, 0n))).toBe(true);
    expect(declaresNothingOwed(view(0n, 1n))).toBe(false);
  });
});

describe("checks fail closed", () => {
  it("treats a missing or partly failed batch of reads as not checked", () => {
    expect(failedReads(undefined)).toBe(true);
    expect(failedReads([{ status: "success" }, { status: "failure" }])).toBe(true);
    expect(failedReads([{ status: "success" }, { status: "success" }])).toBe(false);
  });

  it("allows signing only the next epoch, and only when the next epoch is known", () => {
    expect(nextEpochProblem(undefined, 4n)).toMatch(/Couldn't read which epoch is next/);
    expect(nextEpochProblem(3n, 4n)).toBeNull();
    expect(nextEpochProblem(3n, 5n)).toBe("Epoch 4 is next; this file is for epoch 5. Ask the exchange for the right file.");
    expect(nextEpochProblem(3n, 3n)).toMatch(/Epoch 4 is next/);
  });

  it("tells a customer when their file is not for the latest epoch", () => {
    expect(epochNote(2n, 5n)).toMatch(/epoch 2, but the latest published epoch is 5/);
    expect(epochNote(5n, 5n)).toBeNull();
  });
});
