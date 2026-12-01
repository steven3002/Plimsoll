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

/** A proof older than this is shown as stale: reserves may have moved since it was published. */
export const STALE_AFTER_SECONDS = 24 * 60 * 60;

export function ageSeconds(e: EpochView, nowMs: number): number {
  return Math.max(0, Math.floor(nowMs / 1000) - Math.floor(e.publishedAt.getTime() / 1000));
}

export function isStale(e: EpochView, nowMs: number): boolean {
  return ageSeconds(e, nowMs) > STALE_AFTER_SECONDS;
}

export function formatAge(seconds: number): string {
  const unit = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  if (seconds < 60) return "less than a minute";
  if (seconds < 3600) return unit(Math.floor(seconds / 60), "minute");
  if (seconds < 86_400) return unit(Math.floor(seconds / 3600), "hour");
  return unit(Math.floor(seconds / 86_400), "day");
}

/** An epoch whose totals are all zero declares that customers are owed nothing. */
export function declaresNothingOwed(e: EpochView): boolean {
  return e.liabQor === 0n && e.liabFusd === 0n;
}

/** The reserve accounts' balances right now, in uqor and in fUSD's 6-decimal units. */
export interface LiveReserves {
  qor: bigint;
  fusd: bigint;
}

/** The assets whose reserves right now are below what the latest epoch says customers are owed. */
export function liveShortfalls(e: EpochView, live: LiveReserves): ("QOR" | "fUSD")[] {
  const out: ("QOR" | "fUSD")[] = [];
  if (live.qor < e.liabQor) out.push("QOR");
  if (live.fusd < e.liabFusd) out.push("fUSD");
  return out;
}

/** True when any read of a batch didn't succeed: the page then says it couldn't check instead of showing a state. */
export function failedReads(results: readonly { status: string }[] | undefined): boolean {
  return results === undefined || results.some((r) => r.status !== "success");
}

/** Why an approval file can't be signed now: it isn't for the next epoch, or the next epoch isn't known. */
export function nextEpochProblem(published: bigint | undefined, fileEpoch: bigint): string | null {
  if (published === undefined) return "Couldn't read which epoch is next from QoreChain testnet, so nothing can be signed. Try again in a moment.";
  if (fileEpoch !== published + 1n) return `Epoch ${published + 1n} is next; this file is for epoch ${fileEpoch}. Ask the exchange for the right file.`;
  return null;
}

/** The proof file's epoch compared with the latest one, for a note under the result. */
export function epochNote(fileEpoch: bigint, latest: bigint): string | null {
  return fileEpoch < latest ? `This file is for epoch ${fileEpoch}, but the latest published epoch is ${latest}. Ask the exchange for your current file.` : null;
}
