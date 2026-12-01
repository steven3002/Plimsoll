import { encodeAbiParameters, keccak256, type Hex } from "viem";

import { leafHash, type Entry } from "./leaf.js";

/** A tree node: its hash and the QOR and fUSD totals below it. */
export interface Node {
  hash: Hex;
  sumQor: bigint;
  sumFusd: bigint;
}

const MAX_UINT256 = 2n ** 256n - 1n;

export const ZERO_NODE: Node = { hash: `0x${"00".repeat(32)}`, sumQor: 0n, sumFusd: 0n };

const NODE_TYPES = [
  { type: "bytes32" }, { type: "uint256" }, { type: "uint256" },
  { type: "bytes32" }, { type: "uint256" }, { type: "uint256" },
] as const;

/** keccak256(abi.encode(l.hash, l.sumQor, l.sumFusd, r.hash, r.sumQor, r.sumFusd)); sums are added. */
export function parent(l: Node, r: Node): Node {
  const hash = keccak256(encodeAbiParameters(NODE_TYPES, [l.hash, l.sumQor, l.sumFusd, r.hash, r.sumQor, r.sumFusd]));
  return { hash, sumQor: l.sumQor + r.sumQor, sumFusd: l.sumFusd + r.sumFusd };
}

export interface Tree {
  epoch: bigint;
  /** levels[0] are the leaves in entry order; the last level holds only the root. */
  levels: Node[][];
  root: Hex;
  liabQor: bigint;
  liabFusd: bigint;
}

/**
 * Builds the Merkle-sum tree of an epoch. A level with an odd number of nodes (more than one) pairs its last node
 * with a zero node; a single entry is its own root.
 */
export function buildTree(epoch: bigint, entries: readonly Entry[]): Tree {
  if (entries.length === 0) throw new Error("An epoch needs at least one customer.");
  const ids = new Set<string>();
  for (const e of entries) {
    if (ids.has(e.accountId)) throw new Error(`Account ${e.accountId} appears twice.`);
    ids.add(e.accountId);
  }
  let level: Node[] = entries.map((e) => ({ hash: leafHash(epoch, e), sumQor: e.balanceQor, sumFusd: e.balanceFusd }));
  const levels = [level];
  while (level.length > 1) {
    const next: Node[] = [];
    for (let i = 0; i < level.length; i += 2) next.push(parent(level[i], level[i + 1] ?? ZERO_NODE));
    level = next;
    levels.push(level);
  }
  const [top] = level;
  if (top.sumQor > MAX_UINT256 || top.sumFusd > MAX_UINT256) throw new Error("The balances add up to more than the contract can hold.");
  return { epoch, levels, root: top.hash, liabQor: top.sumQor, liabFusd: top.sumFusd };
}
