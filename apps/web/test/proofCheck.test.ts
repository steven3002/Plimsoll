import { buildTree, proofFor, rootFromProof } from "merkle-sum";
import { describe, expect, it } from "vitest";

import vectors from "../../../packages/merkle-sum/test/vectors.json";
import { checkProof } from "../src/features/check/CheckPage.js";

const CONTRACT = "0x5FbDB2315678afecb367f032d93F642f64180aa3";

describe("the Merkle-sum vectors in the web build", () => {
  for (const c of vectors.cases) {
    const entries = c.entries.map((e) => ({ accountId: e.accountId, balanceQor: BigInt(e.balanceQor), balanceFusd: BigInt(e.balanceFusd), salt: e.salt as `0x${string}` }));
    const tree = buildTree(BigInt(c.epoch), entries);

    it(`rebuilds the root and every proof for ${c.name}`, () => {
      expect([tree.root, tree.liabQor.toString(), tree.liabFusd.toString()]).toEqual([c.root, c.liabQor, c.liabFusd]);
      entries.forEach((e, i) => expect(rootFromProof(proofFor(tree, i, CONTRACT, e.salt, e.accountId)).hash).toBe(c.root));
    });

    it(`reports inclusion only against the published root and totals for ${c.name}`, () => {
      const proof = proofFor(tree, 0, CONTRACT, entries[0].salt, entries[0].accountId);
      const onChain = { root: c.root as `0x${string}`, liabQor: BigInt(c.liabQor), liabFusd: BigInt(c.liabFusd) };
      const ok = checkProof(proof, onChain);
      expect(ok.included).toBe(true);
      expect(ok.message).toMatch(new RegExp(`included in epoch ${c.epoch}\\.$`));
      expect(checkProof(proof, { ...onChain, liabQor: onChain.liabQor + 1n }).included).toBe(false);
      const bad = checkProof({ ...proof, balanceQor: (BigInt(proof.balanceQor) + 1n).toString() }, onChain);
      expect(bad).toMatchObject({ included: false, message: `Your entry isn't in epoch ${c.epoch}. You can file a dispute.` });
      expect(checkProof(proof, null).message).toBe(`Epoch ${c.epoch} hasn't been published yet.`);
    });
  }

  it("says what is included in plain words", () => {
    const tree = buildTree(7n, [{ accountId: "a", balanceQor: 0n, balanceFusd: 120_000_000n, salt: `0x${"11".repeat(32)}` }]);
    const proof = proofFor(tree, 0, CONTRACT, `0x${"11".repeat(32)}`, "a");
    expect(checkProof(proof, { root: tree.root, liabQor: 0n, liabFusd: 120_000_000n }).message).toBe("Your 0 QOR and 120 fUSD are included in epoch 7.");
  });
});
