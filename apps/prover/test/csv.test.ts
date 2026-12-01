import { mkdtempSync, readdirSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { parseProofFile, rootFromProof } from "merkle-sum";
import { describe, expect, it } from "vitest";

import { buildEpoch, shuffled } from "../src/build.ts";
import { parseBalances } from "../src/csv.ts";

const HEAD = "accountId,balanceQor,balanceFusd";

describe("parseBalances", () => {
  it("reads whole balances and skips comments and blank lines", () => {
    const rows = parseBalances(`# demo data\n${HEAD}\n\nalice,120000,5\nbob,0,0\n`);
    expect(rows).toEqual([
      { accountId: "alice", balanceQor: 120000n, balanceFusd: 5n },
      { accountId: "bob", balanceQor: 0n, balanceFusd: 0n },
    ]);
  });

  it("refuses negative balances", () => {
    expect(() => parseBalances(`${HEAD}\nalice,-1,0`)).toThrow(/Line 2: balanceQor is negative/);
    expect(() => parseBalances(`${HEAD}\nalice,1,-0`)).toThrow(/balanceFusd is negative/);
  });

  it("refuses fractional balances", () => {
    expect(() => parseBalances(`${HEAD}\nalice,1.5,0`)).toThrow(/balanceQor is fractional/);
    expect(() => parseBalances(`${HEAD}\nalice,1,.25`)).toThrow(/balanceFusd is fractional/);
  });

  it("refuses malformed rows and files", () => {
    expect(() => parseBalances(`${HEAD}\nalice,1e6,0`)).toThrow(/not a whole number/);
    expect(() => parseBalances(`${HEAD}\nalice,,0`)).toThrow(/not a whole number \(empty\)/);
    expect(() => parseBalances(`${HEAD}\nalice,01,0`)).toThrow(/not a whole number/);
    expect(() => parseBalances(`${HEAD}\nalice,1`)).toThrow(/expected 3 columns/);
    expect(() => parseBalances(`${HEAD}\n../alice,1,1`)).toThrow(/account id/);
    expect(() => parseBalances(`${HEAD}\nalice,1,1\nalice,2,2`)).toThrow(/appears twice/);
    expect(() => parseBalances(`${HEAD}\nalice,1,1\nALICE,2,2`)).toThrow(/appears twice.*capitals/);
    expect(() => parseBalances(`${HEAD}\nAlice,1,1\nalice,2,2`)).toThrow(/appears twice/);
    expect(() => parseBalances(`${HEAD}\nalice,${2n ** 256n},1`)).toThrow(/larger than any amount/);
    expect(() => parseBalances("id,qor,fusd\nalice,1,1")).toThrow(/header/);
    expect(() => parseBalances(`${HEAD}\n`)).toThrow(/no customer rows/);
    expect(() => parseBalances("")).toThrow(/empty/);
  });

  it("reads the demo file", () => {
    const rows = parseBalances(readFileSync(new URL("../demo-balances.csv", import.meta.url), "utf8"));
    expect(rows).toHaveLength(10);
  });
});

describe("buildEpoch", () => {
  it("writes root.json and a proof per customer that reaches the root", () => {
    const outDir = join(mkdtempSync(join(tmpdir(), "prover-")), "epoch-3");
    const rows = parseBalances(`${HEAD}\na,10,1\nb,20,2\nc,30,3`);
    const root = buildEpoch({ rows, epoch: 3n, contract: "0x5FbDB2315678afecb367f032d93F642f64180aa3", outDir });
    expect(root).toMatchObject({ epoch: "3", liabQor: "60", liabFusd: "6", customers: 3, contract: "0x5fbdb2315678afecb367f032d93f642f64180aa3" });
    expect(readdirSync(join(outDir, "proofs")).sort()).toEqual(["a.json", "b.json", "c.json"]);
    for (const f of ["a", "b", "c"]) {
      const proof = parseProofFile(JSON.parse(readFileSync(join(outDir, "proofs", `${f}.json`), "utf8")));
      expect(rootFromProof(proof).hash).toBe(root.root);
    }
    expect(JSON.parse(readFileSync(join(outDir, "root.json"), "utf8"))).toEqual(root);
    expect(() => buildEpoch({ rows, epoch: 3n, contract: "0x5FbDB2315678afecb367f032d93F642f64180aa3", outDir })).toThrow(/already exists/);
  });

  it("draws a different salt per customer", () => {
    const outDir = join(mkdtempSync(join(tmpdir(), "prover-")), "e");
    buildEpoch({ rows: parseBalances(`${HEAD}\na,1,1\nb,1,1`), epoch: 1n, contract: "0x5FbDB2315678afecb367f032d93F642f64180aa3", outDir });
    const salts = ["a", "b"].map((f) => JSON.parse(readFileSync(join(outDir, "proofs", `${f}.json`), "utf8")).salt);
    expect(salts[0]).not.toBe(salts[1]);
  });
});

describe("buildEpoch keeps customers private", () => {
  const rows = parseBalances(`${HEAD}\nalice,10,5\nbob,777,888\ncarol,3,3\ndan,4,4`);
  const build = (random?: (bound: number) => number) => {
    const outDir = join(mkdtempSync(join(tmpdir(), "prover-")), "e");
    buildEpoch({ rows, epoch: 1n, contract: "0x5FbDB2315678afecb367f032d93F642f64180aa3", outDir, random });
    return outDir;
  };
  const firstSibling = (dir: string, id: string) => {
    const p = parseProofFile(JSON.parse(readFileSync(join(dir, "proofs", `${id}.json`), "utf8")));
    return `${p.path[0].sumQor}/${p.path[0].sumFusd}`;
  };

  it("does not put a customer next to the next row of the balances file", () => {
    const neighbours = new Set<string>();
    for (let i = 0; i < 40; i++) neighbours.add(firstSibling(build(), "alice"));
    expect(neighbours.size).toBeGreaterThan(1);
  });

  it("shuffles with the given random source and keeps every item", () => {
    expect(shuffled([1, 2, 3, 4], () => 0)).toEqual([2, 3, 4, 1]);
    expect(shuffled([1, 2, 3, 4], (bound) => bound - 1)).toEqual([1, 2, 3, 4]);
    expect([...shuffled([1, 2, 3, 4, 5])].sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it("writes proof files readable by their owner only", () => {
    const dir = build();
    expect((statSync(join(dir, "proofs", "alice.json")).mode & 0o777).toString(8)).toBe("600");
    expect((statSync(join(dir, "root.json")).mode & 0o777).toString(8)).toBe("600");
    expect((statSync(join(dir, "proofs")).mode & 0o777).toString(8)).toBe("700");
  });
});
