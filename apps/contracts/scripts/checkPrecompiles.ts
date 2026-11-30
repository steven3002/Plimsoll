/**
 * Checks QoreChain's PQC precompiles live on testnet with plain eth_call (never a state override): pqcKeyStatus
 * for the deployed Plimsoll's auditor must match the pinned key hash, and pqcVerify must answer 32 bytes (false)
 * for a zero signature rather than empty data.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { qorechainTestnet } from "@qorechain/evm";
import { IQORE_PQC_ABI, PQC_VERIFY_ADDRESS, keyStatus } from "bowline";
import { createPublicClient, encodeFunctionData, http, keccak256, parseAbi, toHex } from "viem";

const file = resolve(import.meta.dirname, "../ignition/deployments/chain-9800/deployed_addresses.json");
if (!existsSync(file)) throw new Error("Plimsoll is not deployed on testnet yet (no chain-9800 deployment).");
const plimsoll = JSON.parse(readFileSync(file, "utf8"))["PlimsollModule#Plimsoll"] as `0x${string}`;

const client = createPublicClient({ chain: qorechainTestnet, transport: http("https://evm-testnet.qore.host") });
const abi = parseAbi(["function auditor() view returns (address)", "function auditorKeyHash() view returns (bytes32)"]);
const auditor = await client.readContract({ address: plimsoll, abi, functionName: "auditor" });
const pinned = await client.readContract({ address: plimsoll, abi, functionName: "auditorKeyHash" });

const status = await keyStatus(client, auditor);
const live = keccak256(status.pubkey);
console.log(`Plimsoll ${plimsoll}; auditor ${auditor}`);
console.log(`pqcKeyStatus: registered=${status.registered} algorithmId=${status.algorithmId} possessionProven=${status.possessionProven} pubkey=${(status.pubkey.length - 2) / 2} bytes`);
console.log(`key hash live ${live}; pinned ${pinned}; ${live === pinned ? "MATCH" : "MISMATCH"}`);

const data = encodeFunctionData({ abi: IQORE_PQC_ABI, functionName: "pqcVerify", args: [status.pubkey, toHex(new Uint8Array(4627)), "0x01"] });
const raw = (await client.call({ to: PQC_VERIFY_ADDRESS, data })).data ?? "0x";
console.log(`pqcVerify(zero signature): ${(raw.length - 2) / 2} bytes, ${raw === "0x" ? "EMPTY (inactive)" : BigInt(raw) === 0n ? "false" : "true"}`);
if (live !== pinned || raw === "0x" || !status.possessionProven) process.exitCode = 1;
