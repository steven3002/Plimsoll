import { buildTree, parseProofFile, proofFor, rootFromProof } from "merkle-sum";
import { describe, expect, it } from "vitest";

import vectors from "../../../packages/merkle-sum/test/vectors.json";
import demo from "../public/demo/demo-alice-epoch-3.json";
import { allRungs, climb, leafNode, topChecks } from "../src/features/check/ladder.js";

const CONTRACT = "0x5FbDB2315678afecb367f032d93F642f64180aa3";

describe("the inclusion ladder computes exactly what the proof check computes", () => {
  for (const c of vectors.cases) {
    const entries = c.entries.map((e) => ({ accountId: e.accountId, balanceQor: BigInt(e.balanceQor), balanceFusd: BigInt(e.balanceFusd), salt: e.salt as `0x${string}` }));
    const tree = buildTree(BigInt(c.epoch), entries);
    it(`reaches the root of ${c.name} from every entry, one rung per level`, () => {
      entries.forEach((e, i) => {
        const proof = proofFor(tree, i, CONTRACT, e.salt, e.accountId);
        const rungs = allRungs(proof);
        const reached = rootFromProof(proof);
        expect(rungs).toHaveLength(proof.path.length);
        const top = rungs.at(-1)?.running ?? leafNode(proof);
        expect(top.hash).toBe(reached.hash);
        expect([top.sumQor, top.sumFusd]).toEqual([reached.sumQor, reached.sumFusd]);
        expect(leafNode(proof).hash).toBe(reached.leaf);
        rungs.forEach((r, j) => expect(r.kind).toBe(r.sibling.sumQor === 0n && r.sibling.sumFusd === 0n && /^0x0+$/.test(r.sibling.hash) ? "empty" : j === 0 ? "entry" : "group"));
      });
    });
  }

  it("climbs one rung at a time with running totals", () => {
    const proof = parseProofFile(demo);
    const first = climb(proof, leafNode(proof), 0);
    expect(first.running.sumQor).toBe(BigInt(proof.balanceQor) + BigInt(proof.path[0].sumQor));
    expect(first.side).toBe(proof.path[0].side);
  });

  it("checks the fingerprint and the totals separately", () => {
    const n = { hash: `0x${"ab".repeat(32)}` as const, sumQor: 5n, sumFusd: 6n };
    expect(topChecks(n, { root: n.hash.toUpperCase().replace("0X", "0x"), liabQor: 5n, liabFusd: 6n })).toEqual({ fingerprint: true, totals: true });
    expect(topChecks(n, { root: n.hash, liabQor: 4n, liabFusd: 6n })).toEqual({ fingerprint: true, totals: false });
    expect(topChecks(n, { root: `0x${"cd".repeat(32)}`, liabQor: 5n, liabFusd: 6n })).toEqual({ fingerprint: false, totals: true });
  });
});

describe("the shipped sample proof file", () => {
  // Read from the chain on 1 Dec 2026 (epochs(3) on 0x197A2f36007Ab289147423B9eB5E610F87EfbFb3); the page re-reads it live.
  const EPOCH_3 = { root: "0xbe34b1b95ac2635bbf6e8ebd8f8b759b44b9238660f1b636747d86a669211df3", liabQor: 601_000n, liabFusd: 750_000_000n };

  it("is a demo customer's real proof for epoch 3 of the deployed contract", () => {
    const proof = parseProofFile(demo);
    expect(proof.accountId).toBe("demo-alice");
    expect(proof.epoch).toBe("3");
    expect(proof.contract).toBe("0x197a2f36007ab289147423b9eb5e610f87efbfb3");
    const reached = rootFromProof(proof);
    expect(topChecks(reached, EPOCH_3)).toEqual({ fingerprint: true, totals: true });
  });

  it("stops matching when one number is edited", () => {
    const edited = parseProofFile({ ...demo, balanceQor: (BigInt(demo.balanceQor) + 1n).toString() });
    expect(topChecks(rootFromProof(edited), EPOCH_3)).toEqual({ fingerprint: false, totals: false });
  });
});
