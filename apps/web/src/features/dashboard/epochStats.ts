import type { Hex } from "viem";

/** The tuple `epochs(n)` returns, in field order. */
export type EpochTuple = readonly [Hex, bigint, bigint, bigint, bigint, bigint, bigint, bigint, bigint, boolean, bigint];

export interface EpochView {
  epoch: bigint;
  root: Hex;
  liabQor: bigint;
  liabFusd: bigint;
  resQor: bigint;
  resFusd: bigint;
  ratioQorBps: bigint;
  ratioFusdBps: bigint;
  pqShareQorBps: bigint;
  pqShareFusdBps: bigint;
  solvent: boolean;
  publishedAt: Date;
  disputes: bigint;
}

export function epochView(epoch: bigint, t: EpochTuple, disputes: bigint): EpochView {
  const [root, liabQor, liabFusd, resQor, resFusd, ratioQorBps, ratioFusdBps, pqShareQorBps, pqShareFusdBps, solvent, publishedAt] = t;
  return { epoch, root, liabQor, liabFusd, resQor, resFusd, ratioQorBps, ratioFusdBps, pqShareQorBps, pqShareFusdBps, solvent, publishedAt: new Date(Number(publishedAt) * 1000), disputes };
}

/** Both QOR (uqor) and fUSD use 6 decimals in Plimsoll's figures. */
export function formatUnits6(value: bigint): string {
  const whole = value / 1_000_000n;
  const frac = (value % 1_000_000n).toString().padStart(6, "0").replace(/0+$/, "");
  return `${whole.toLocaleString("en-US")}${frac ? `.${frac}` : ""}`;
}

export const formatQor = (uqor: bigint) => `${formatUnits6(uqor)} QOR`;
export const formatFusd = (units: bigint) => `${formatUnits6(units)} fUSD`;

/** Basis points as a percentage with two decimals: 16000 → "160.00%". */
export function formatBps(bps: bigint): string {
  return `${bps / 100n}.${(bps % 100n).toString().padStart(2, "0")}%`;
}

/** The assets whose reserves are below their liabilities. */
export function shortfalls(e: EpochView): ("QOR" | "fUSD")[] {
  const out: ("QOR" | "fUSD")[] = [];
  if (e.resQor < e.liabQor) out.push("QOR");
  if (e.resFusd < e.liabFusd) out.push("fUSD");
  return out;
}

export function statusLine(e: EpochView): string {
  const short = shortfalls(e);
  if (e.solvent && short.length === 0) return `Epoch ${e.epoch}: SOLVENT. Reserves cover every asset's liabilities.`;
  return `Epoch ${e.epoch}: SHORTFALL in ${short.join(" and ")}. Reserves don't cover what customers are owed.`;
}
