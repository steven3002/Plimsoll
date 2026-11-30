/**
 * Writes Plimsoll's ABI, testnet address and deploy block into apps/web/src/chain/generated/contracts.ts,
 * from the Hardhat artifact and the Ignition deployment for chain 9800 (address and block are null before it).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const deployment = resolve(root, "ignition/deployments/chain-9800");
const target = resolve(root, "../web/src/chain/generated/contracts.ts");
const FUTURE = "PlimsollModule#Plimsoll";

const artifact = JSON.parse(readFileSync(resolve(root, "artifacts/contracts/solvency/Plimsoll.sol/Plimsoll.json"), "utf8"));

let address: string | null = null;
let deployBlock: number | null = null;
if (existsSync(resolve(deployment, "deployed_addresses.json"))) {
  address = JSON.parse(readFileSync(resolve(deployment, "deployed_addresses.json"), "utf8"))[FUTURE] ?? null;
  for (const line of readFileSync(resolve(deployment, "journal.jsonl"), "utf8").split("\n")) {
    if (!line.trim()) continue;
    const entry = JSON.parse(line);
    if (entry.type === "TRANSACTION_CONFIRM" && entry.futureId === FUTURE) deployBlock = entry.receipt.blockNumber;
  }
}

const source = `// Written by apps/contracts/scripts/exportAbi.ts; do not edit by hand.
export const plimsollAddress = ${JSON.stringify(address)} as \`0x\${string}\` | null;
export const plimsollDeployBlock = ${deployBlock === null ? "null" : `${deployBlock}n`} as bigint | null;
export const plimsollAbi = ${JSON.stringify(artifact.abi, null, 2)} as const;
`;
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, source);
console.log(`wrote ${target}`);
console.log(`address: ${address ?? "(not deployed yet)"}; deploy block: ${deployBlock ?? "-"}; ABI entries: ${artifact.abi.length}`);
