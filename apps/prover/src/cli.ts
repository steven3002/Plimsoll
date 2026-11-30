import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";

import { buildEpoch } from "./build.js";
import { parseBalances } from "./csv.js";

const USAGE = "Usage: prover build --csv <balances.csv> --epoch <n> --contract <0x address> [--out <directory>]";

function main(): void {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { csv: { type: "string" }, epoch: { type: "string" }, contract: { type: "string" }, out: { type: "string" } },
  });
  if (positionals[0] !== "build" || !values.csv || !values.epoch || !values.contract) throw new Error(USAGE);
  if (!/^[1-9][0-9]*$/.test(values.epoch)) throw new Error("--epoch must be a whole number, 1 or more.");
  const cwd = process.env.INIT_CWD ?? process.cwd();
  const outDir = resolve(cwd, values.out ?? `epoch-${values.epoch}`);
  const rows = parseBalances(readFileSync(resolve(cwd, values.csv), "utf8"));
  const root = buildEpoch({ rows, epoch: BigInt(values.epoch), contract: values.contract, outDir });
  console.log(`Epoch ${root.epoch}: ${root.customers} customers`);
  console.log(`root     ${root.root}`);
  console.log(`liabQor  ${root.liabQor} uqor`);
  console.log(`liabFusd ${root.liabFusd} (6 decimals)`);
  console.log(`Wrote ${outDir}/root.json for the auditor and one proof file per customer in ${outDir}/proofs/.`);
  console.log("Proof files hold each customer's salt: send each one only to its customer. Nothing was uploaded.");
}

try {
  main();
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
}
