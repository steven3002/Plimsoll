import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { buildTree, proofFor } from "merkle-sum";
import { getAddress, isAddress, toHex, type Hex } from "viem";

import type { BalanceRow } from "./csv.js";

/** The epoch summary the auditor checks and signs. It holds no balances or salts. */
export interface RootFile {
  kind: "plimsoll-epoch";
  version: 1;
  contract: string;
  epoch: string;
  root: Hex;
  liabQor: string;
  liabFusd: string;
  customers: number;
}

export interface BuildOptions {
  rows: BalanceRow[];
  epoch: bigint;
  contract: string;
  outDir: string;
  /** Source of 32-byte salts; a fresh random salt per customer per epoch by default. */
  salt?: () => Hex;
  /** Source of a random integer in [0, bound); the system random generator by default. */
  random?: (bound: number) => number;
}

/** An unbiased random integer in [0, bound), by rejection sampling on 32-bit draws. */
function randomBelow(bound: number): number {
  const limit = Math.floor(2 ** 32 / bound) * bound;
  const draw = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(draw);
    if (draw[0] < limit) return draw[0] % bound;
  }
}

/** A Fisher–Yates shuffle, so a customer's neighbour in the tree is not the next row of the balances file. */
export function shuffled<T>(items: readonly T[], random: (bound: number) => number = randomBelow): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const PRIVATE_FILE = { mode: 0o600 } as const;

/**
 * Builds the tree, with the customers in a random order, and writes `root.json` and `proofs/<accountId>.json` into
 * a new directory. Everything is written readable by the owner only: a proof file holds a customer's salt.
 */
export function buildEpoch({ rows, epoch, contract, outDir, salt, random }: BuildOptions): RootFile {
  if (epoch < 1n) throw new Error("The epoch number must be 1 or more.");
  if (!isAddress(contract)) throw new Error(`"${contract}" is not a contract address.`);
  if (existsSync(outDir)) throw new Error(`${outDir} already exists; choose a new output directory.`);
  const nextSalt = salt ?? (() => toHex(crypto.getRandomValues(new Uint8Array(32))));
  const entries = shuffled(rows, random).map((r) => ({ ...r, salt: nextSalt() }));
  const tree = buildTree(epoch, entries);
  const address = getAddress(contract);

  mkdirSync(join(outDir, "proofs"), { recursive: true, mode: 0o700 });
  entries.forEach((e, i) => {
    const proof = proofFor(tree, i, address, e.salt, e.accountId);
    writeFileSync(join(outDir, "proofs", `${e.accountId}.json`), `${JSON.stringify(proof, null, 2)}\n`, PRIVATE_FILE);
  });
  const root: RootFile = {
    kind: "plimsoll-epoch",
    version: 1,
    contract: address.toLowerCase(),
    epoch: epoch.toString(),
    root: tree.root,
    liabQor: tree.liabQor.toString(),
    liabFusd: tree.liabFusd.toString(),
    customers: entries.length,
  };
  writeFileSync(join(outDir, "root.json"), `${JSON.stringify(root, null, 2)}\n`, PRIVATE_FILE);
  return root;
}
