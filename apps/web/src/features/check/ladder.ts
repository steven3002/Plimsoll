import { leafHash, parent, ZERO_NODE, type Node, type ProofFile } from "merkle-sum";

/** One rung of the inclusion ladder: the neighbour added at this level and the running node it produces. */
export interface Rung {
  level: number;
  side: "left" | "right";
  /** What the neighbour is: a single entry at the bottom level, a group of entries above it, or an empty slot. */
  kind: "entry" | "group" | "empty";
  sibling: Node;
  running: Node;
}

/** Your own entry, rebuilt from the file: the bottom of the ladder. */
export function leafNode(proof: ProofFile): Node {
  const balanceQor = BigInt(proof.balanceQor);
  const balanceFusd = BigInt(proof.balanceFusd);
  return { hash: leafHash(BigInt(proof.epoch), { accountId: proof.accountId, balanceQor, balanceFusd, salt: proof.salt }), sumQor: balanceQor, sumFusd: balanceFusd };
}

/**
 * Climbs one level: hashes the running node with the neighbour, exactly as `rootFromProof` does.
 * The ladder calls this once per rung, so a rung is ticked only after its own hash has been computed.
 */
export function climb(proof: ProofFile, below: Node, level: number): Rung {
  const s = proof.path[level];
  const sibling: Node = { hash: s.hash, sumQor: BigInt(s.sumQor), sumFusd: BigInt(s.sumFusd) };
  const running = s.side === "right" ? parent(below, sibling) : parent(sibling, below);
  const empty = sibling.hash.toLowerCase() === ZERO_NODE.hash && sibling.sumQor === 0n && sibling.sumFusd === 0n;
  return { level, side: s.side, kind: empty ? "empty" : level === 0 ? "entry" : "group", sibling, running };
}

/** Every rung at once (for reduced motion and for tests). */
export function allRungs(proof: ProofFile): Rung[] {
  const out: Rung[] = [];
  let node = leafNode(proof);
  for (let i = 0; i < proof.path.length; i++) {
    const r = climb(proof, node, i);
    out.push(r);
    node = r.running;
  }
  return out;
}

/** The two comparisons at the top of the ladder: the fingerprint (root) and the totals. */
export function topChecks(reached: Node, onChain: { root: string; liabQor: bigint; liabFusd: bigint }) {
  return {
    fingerprint: reached.hash.toLowerCase() === onChain.root.toLowerCase(),
    totals: reached.sumQor === onChain.liabQor && reached.sumFusd === onChain.liabFusd,
  };
}
