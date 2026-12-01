import { keccak256 } from "viem";
import { describe, expect, it } from "vitest";

import { readLive } from "../src/features/dashboard/liveChecks.js";

const A = "0xC615D4b9113ad15DE39A0b9c0c59F9055774f2b7";
const B = "0x2D41C07b1ea7898de91F96135BaC1D777024C4AB";
const FUSD = "0x97143B771D34ddb9130b807b135Ae675A5a963CA";
const AUDITOR = "0xd22b2CCcbed549Ac949825FF9E23b4F988563AD6";
const PUBKEY = `0x${"ab".repeat(2592)}` as const;

function fake(opts: { wei?: Record<string, bigint>; fusd?: Record<string, bigint>; failBalance?: boolean; failStatus?: boolean; registered?: boolean }) {
  return {
    getBalance: async ({ address }: { address: string }) => {
      if (opts.failBalance) throw new Error("HTTP request failed");
      return opts.wei?.[address] ?? 0n;
    },
    readContract: async (args: { functionName: string; args: readonly [string] }) => {
      if (args.functionName === "balanceOf") return opts.fusd?.[args.args[0]] ?? 0n;
      if (opts.failStatus) return "0x" as never;
      return [opts.registered ?? true, 1, PUBKEY, true];
    },
  } as never;
}

describe("readLive", () => {
  it("sums the reserves like the contract: wei summed first, then rounded down to uqor", async () => {
    const live = await readLive(fake({ wei: { [A]: 1_500_000_000_000n, [B]: 1_500_000_000_000n }, fusd: { [A]: 7n, [B]: 5n } }), [A, B], FUSD, AUDITOR);
    expect(live.qor).toBe(3n);
    expect(live.fusd).toBe(12n);
    expect(live.auditorKeyHash).toBe(keccak256(PUBKEY));
  });

  it("reports no key hash when the auditor has no registered key", async () => {
    const live = await readLive(fake({ registered: false }), [A], FUSD, AUDITOR);
    expect(live.auditorKeyHash).toBeNull();
  });

  it("rejects when any read fails, so a partial answer is never shown", async () => {
    await expect(readLive(fake({ failBalance: true }), [A], FUSD, AUDITOR)).rejects.toThrow(/HTTP request failed/);
    await expect(readLive(fake({ failStatus: true }), [A], FUSD, AUDITOR)).rejects.toThrow();
  });
});
