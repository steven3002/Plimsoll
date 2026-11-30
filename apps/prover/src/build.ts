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
}

/** Builds the tree and writes `root.json` and `proofs/<accountId>.json` into a new directory. */
export function buildEpoch({ rows, epoch, contract, outDir, salt }: BuildOptions): RootFile {
  if (epoch < 1n) throw new Error("The epoch number must be 1 or more.");
  if (!isAddress(contract)) throw new Error(`"${contract}" is not a contract address.`);
  if (existsSync(outDir)) throw new Error(`${outDir} already exists; choose a new output directory.`);
  const nextSalt = salt ?? (() => toHex(crypto.getRandomValues(new Uint8Array(32))));
  const entries = rows.map((r) => ({ ...r, salt: nextSalt() }));
  const tree = buildTree(epoch, entries);
  const address = getAddress(contract);

  mkdirSync(join(outDir, "proofs"), { recursive: true });
  entries.forEach((e, i) => {
    const proof = proofFor(tree, i, address, e.salt, e.accountId);
    writeFileSync(join(outDir, "proofs", `${e.accountId}.json`), `${JSON.stringify(proof, null, 2)}\n`);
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
  writeFileSync(join(outDir, "root.json"), `${JSON.stringify(root, null, 2)}\n`);
  return root;
}
