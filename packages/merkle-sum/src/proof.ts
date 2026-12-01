import type { Hex } from "viem";

import { leafHash } from "./leaf.js";
import { parent, ZERO_NODE, type Node, type Tree } from "./tree.js";

/** A sibling on the path to the root; `side` is where the sibling sits. */
export interface PathStep {
  hash: Hex;
  sumQor: string;
  sumFusd: string;
  side: "left" | "right";
}

/** The file a customer receives: everything needed to rebuild their leaf and walk to the root. */
export interface ProofFile {
  kind: "plimsoll-proof";
  version: 1;
  contract: string;
  epoch: string;
  accountId: string;
  balanceQor: string;
  balanceFusd: string;
  salt: Hex;
  path: PathStep[];
}

export function proofFor(tree: Tree, index: number, contract: string, salt: Hex, accountId: string): ProofFile {
  const leaf = tree.levels[0][index];
  if (!leaf) throw new Error(`No entry at position ${index}.`);
  const path: PathStep[] = [];
  let i = index;
  for (const level of tree.levels.slice(0, -1)) {
    const right = i % 2 === 0;
    const sibling = level[right ? i + 1 : i - 1] ?? ZERO_NODE;
    path.push({ hash: sibling.hash, sumQor: sibling.sumQor.toString(), sumFusd: sibling.sumFusd.toString(), side: right ? "right" : "left" });
    i = Math.floor(i / 2);
  }
  return {
    kind: "plimsoll-proof",
    version: 1,
    contract: contract.toLowerCase(),
    epoch: tree.epoch.toString(),
    accountId,
    balanceQor: leaf.sumQor.toString(),
    balanceFusd: leaf.sumFusd.toString(),
    salt,
    path,
  };
}

const UINT = /^(0|[1-9][0-9]{0,77})$/;
const MAX_UINT256 = 2n ** 256n - 1n;
const HASH = /^0x[0-9a-fA-F]{64}$/;

function uint(value: unknown, field: string): bigint {
  if (typeof value !== "string" || !UINT.test(value)) throw new Error(`The proof file's ${field} is not a whole, non-negative number.`);
  const n = BigInt(value);
  if (n > MAX_UINT256) throw new Error(`The proof file's ${field} is larger than any amount the contract can hold.`);
  return n;
}

/** Checks a parsed JSON value is a well-formed proof file. */
export function parseProofFile(value: unknown): ProofFile {
  const p = value as Partial<ProofFile> | null;
  if (!p || p.kind !== "plimsoll-proof" || p.version !== 1) throw new Error("This is not a Plimsoll proof file (version 1).");
  if (typeof p.contract !== "string" || !/^0x[0-9a-fA-F]{40}$/.test(p.contract)) throw new Error("The proof file's contract address is malformed.");
  if (typeof p.accountId !== "string" || p.accountId.length === 0 || p.accountId.length > 256) throw new Error("The proof file has no valid account id.");
  uint(p.epoch, "epoch");
  uint(p.balanceQor, "QOR balance");
  uint(p.balanceFusd, "fUSD balance");
  if (typeof p.salt !== "string" || !HASH.test(p.salt)) throw new Error("The proof file's salt is malformed.");
  if (!Array.isArray(p.path) || p.path.length > 64) throw new Error("The proof file's path is malformed.");
  for (const s of p.path) {
    if (!s || typeof s.hash !== "string" || !HASH.test(s.hash) || (s.side !== "left" && s.side !== "right")) {
      throw new Error("The proof file's path is malformed.");
    }
    uint(s.sumQor, "path sum");
    uint(s.sumFusd, "path sum");
  }
  return p as ProofFile;
}

/** Rebuilds the leaf and walks the path; returns the root it reaches, with that root's totals. */
export function rootFromProof(proof: ProofFile): Node & { leaf: Hex } {
  const epoch = uint(proof.epoch, "epoch");
  const balanceQor = uint(proof.balanceQor, "QOR balance");
  const balanceFusd = uint(proof.balanceFusd, "fUSD balance");
  const leaf = leafHash(epoch, { accountId: proof.accountId, balanceQor, balanceFusd, salt: proof.salt });
  let node: Node = { hash: leaf, sumQor: balanceQor, sumFusd: balanceFusd };
  for (const s of proof.path) {
    const sibling: Node = { hash: s.hash, sumQor: uint(s.sumQor, "path sum"), sumFusd: uint(s.sumFusd, "path sum") };
    node = s.side === "right" ? parent(node, sibling) : parent(sibling, node);
  }
  return { ...node, leaf };
}
