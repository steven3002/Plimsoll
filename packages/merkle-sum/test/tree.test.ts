import { describe, expect, it } from "vitest";

import { buildTree, leafHash, parseProofFile, proofFor, rootFromProof, type Entry } from "../src/index.ts";
import vectors from "./vectors.json";

const CONTRACT = "0x5FbDB2315678afecb367f032d93F642f64180aa3";

function entriesOf(c: (typeof vectors.cases)[number]): Entry[] {
  return c.entries.map((e) => ({
    accountId: e.accountId,
    balanceQor: BigInt(e.balanceQor),
    balanceFusd: BigInt(e.balanceFusd),
    salt: e.salt as `0x${string}`,
  }));
}

describe("Merkle-sum vectors", () => {
  for (const c of vectors.cases) {
    it(`matches the leaves, root and totals for ${c.name}`, () => {
      const entries = entriesOf(c);
      const tree = buildTree(BigInt(c.epoch), entries);
      expect(entries.map((e) => leafHash(BigInt(c.epoch), e))).toEqual(c.leaves);
      expect(tree.root).toBe(c.root);
      expect(tree.liabQor.toString()).toBe(c.liabQor);
      expect(tree.liabFusd.toString()).toBe(c.liabFusd);
    });

    it(`gives every customer a proof that reaches the root for ${c.name}`, () => {
      const entries = entriesOf(c);
      const tree = buildTree(BigInt(c.epoch), entries);
      entries.forEach((e, i) => {
        const proof = parseProofFile(JSON.parse(JSON.stringify(proofFor(tree, i, CONTRACT, e.salt, e.accountId))));
        const reached = rootFromProof(proof);
        expect(reached.hash).toBe(c.root);
        expect([reached.sumQor.toString(), reached.sumFusd.toString()]).toEqual([c.liabQor, c.liabFusd]);
      });
    });
  }
});

describe("Merkle-sum proofs refuse changes", () => {
  const c = vectors.cases[3];
  const entries = entriesOf(c);
  const tree = buildTree(BigInt(c.epoch), entries);
  const proof = proofFor(tree, 2, CONTRACT, entries[2].salt, entries[2].accountId);

  it("does not reach the root with a changed balance, salt, epoch or sibling sum", () => {
    expect(rootFromProof({ ...proof, balanceFusd: "8" }).hash).not.toBe(c.root);
    expect(rootFromProof({ ...proof, salt: entries[0].salt }).hash).not.toBe(c.root);
    expect(rootFromProof({ ...proof, epoch: "13" }).hash).not.toBe(c.root);
    const path = proof.path.map((s, i) => (i === 0 ? { ...s, sumQor: (BigInt(s.sumQor) + 1n).toString() } : s));
    expect(rootFromProof({ ...proof, path }).hash).not.toBe(c.root);
  });

  it("refuses malformed proof files", () => {
    expect(() => parseProofFile({ ...proof, kind: "other" })).toThrow(/not a Plimsoll proof/);
    expect(() => parseProofFile({ ...proof, balanceQor: "-1" })).toThrow(/whole, non-negative/);
    expect(() => parseProofFile({ ...proof, balanceQor: "1.5" })).toThrow(/whole, non-negative/);
    expect(() => parseProofFile({ ...proof, salt: "0x12" })).toThrow(/salt/);
    expect(() => parseProofFile({ ...proof, path: [{ ...proof.path[0], side: "up" }] })).toThrow(/path/);
    expect(() => parseProofFile({ ...proof, balanceQor: "9".repeat(5000) })).toThrow(/whole, non-negative/);
    expect(() => parseProofFile({ ...proof, balanceFusd: (2n ** 256n).toString() })).toThrow(/larger than any amount/);
    expect(() => parseProofFile({ ...proof, accountId: "x".repeat(257) })).toThrow(/account id/);
  });

  it("refuses an empty epoch, a repeated account and a negative balance", () => {
    expect(() => buildTree(1n, [])).toThrow(/at least one/);
    expect(() => buildTree(1n, [entries[0], entries[0]])).toThrow(/twice/);
    expect(() => buildTree(1n, [{ ...entries[0], balanceQor: -1n }])).toThrow(/negative/);
    const huge = 2n ** 255n + 1n;
    expect(() => buildTree(1n, [{ ...entries[0], balanceQor: huge }, { ...entries[1], balanceQor: huge }])).toThrow(/more than the contract can hold/);
  });
});
