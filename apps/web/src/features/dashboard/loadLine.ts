import { formatUnits6, type EpochView } from "./epochStats.js";

export type Asset = "QOR" | "fUSD";

/** One asset's figures for an epoch, in base units (uqor, or fUSD's 6-decimal units). */
export interface AssetLine {
  asset: Asset;
  held: bigint;
  owed: bigint;
  ratioBps: bigint;
  shareBps: bigint;
}

/** Always QOR then fUSD: rows are never re-sorted, so a shortfall can't move out of sight. */
export function assetLines(e: EpochView): AssetLine[] {
  return [
    { asset: "QOR", held: e.resQor, owed: e.liabQor, ratioBps: e.ratioQorBps, shareBps: e.pqShareQorBps },
    { asset: "fUSD", held: e.resFusd, owed: e.liabFusd, ratioBps: e.ratioFusdBps, shareBps: e.pqShareFusdBps },
  ];
}

/** Where the water and the load line sit on a 0-based track whose length is the larger of the two amounts. */
export interface Geometry {
  /** Nothing held and nothing owed: an empty track. */
  empty: boolean;
  nothingOwed: boolean;
  /** Owed is more than held: the water rises past the line. */
  overload: boolean;
  /** Percent of the track, from 0. */
  waterPct: number;
  linePct: number;
}

export function geometry(held: bigint, owed: bigint): Geometry {
  const scale = held > owed ? held : owed;
  if (scale === 0n) return { empty: true, nothingOwed: true, overload: false, waterPct: 0, linePct: 0 };
  const pct = (x: bigint) => Number((x * 1_000_000n) / scale) / 10_000;
  return { empty: false, nothingOwed: owed === 0n, overload: owed > held, waterPct: pct(owed), linePct: pct(held) };
}

/**
 * Basis points as a percentage, always rounded down so a shortfall can't read as covered:
 * one decimal below 200% (9,996 → "99.9%"), whole percent from 200% (34,109 → "341%").
 */
export function percentFloor(bps: bigint): string {
  const whole = bps / 100n;
  const tenth = (bps % 100n) / 10n;
  const head = whole.toLocaleString("en-US");
  return bps >= 20_000n || tenth === 0n ? `${head}%` : `${head}.${tenth}%`;
}

/** The ratio held/owed in basis points, rounded down like the contract; null when nothing is owed. */
export function ratioBps(held: bigint, owed: bigint): bigint | null {
  return owed === 0n ? null : (held * 10_000n) / owed;
}

/** How much more is owed than held, or null when covered. */
export function shortBy(held: bigint, owed: bigint): bigint | null {
  return owed > held ? owed - held : null;
}

/** The covered figure in words; the contract's 10,000 bps for "nothing owed" is never shown as 100%. */
export function coverText(l: Pick<AssetLine, "asset" | "held" | "owed" | "ratioBps">): string {
  if (l.owed === 0n) return l.held === 0n ? `Nothing held or owed in ${l.asset}` : `Nothing owed in ${l.asset}`;
  return `covered ${percentFloor(l.ratioBps)}`;
}

const amount = (asset: Asset, v: bigint) => `${formatUnits6(v)} ${asset}`;

/** One sentence per asset, for captions and screen readers. */
export function assetSentence(l: AssetLine): string {
  if (l.owed === 0n) return l.held === 0n ? `nothing is held or owed in ${l.asset}` : `nothing is owed in ${l.asset} (${amount(l.asset, l.held)} held)`;
  const short = shortBy(l.held, l.owed);
  return short === null
    ? `${l.asset} reserves of ${amount(l.asset, l.held)} cover the ${amount(l.asset, l.owed)} owed to customers (${percentFloor(l.ratioBps)})`
    : `${l.asset} reserves of ${amount(l.asset, l.held)} are short of the ${amount(l.asset, l.owed)} owed by ${amount(l.asset, short)} (${percentFloor(l.ratioBps)})`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "1 Dec 2026, 12:41 UTC", whatever the visitor's time zone. */
export function formatUtc(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} UTC`;
}

export function epochSentence(e: EpochView): string {
  const lines = assetLines(e);
  const short = lines.filter((l) => l.owed > l.held).map((l) => l.asset);
  const verdict = e.solvent && short.length === 0 ? "Solvent." : short.length > 0 ? `Shortfall in ${short.join(" and ")}.` : "Shortfall.";
  return `Epoch ${e.epoch}, published ${formatUtc(e.publishedAt)}: ${lines.map(assetSentence).join("; ")}. ${verdict}`;
}
