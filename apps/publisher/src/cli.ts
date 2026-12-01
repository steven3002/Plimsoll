import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { buildRegisterPqcKeyMsg, fetchEvmWindow, fetchPqcStatus, signProofOfPossession } from "@qorechain/sdk";
import { decodeEventLog } from "viem";

import { botAccount, broadcastNative, NETWORK } from "./account.js";
import { parseApproval, PLIMSOLL_ABI, publish } from "./publish.js";

const PLAN = {
  blocks: BigInt(process.env.PUBLISHER_WINDOW_BLOCKS ?? "17280"),
  maxTxs: BigInt(process.env.PUBLISHER_WINDOW_TXS ?? "5"),
  gasPerTx: BigInt(process.env.PUBLISHER_GAS_LIMIT ?? "1500000"),
  maxFeePerGas: BigInt(process.env.PUBLISHER_MAX_FEE_GWEI ?? "250") * 10n ** 9n,
};

async function status(): Promise<void> {
  const account = await botAccount();
  console.log(`publisher bot: ${account.evm} (${account.cosmos})`);
  const pqc = await fetchPqcStatus({ rest: NETWORK.rest, address: account.cosmos });
  console.log(`ML-DSA-87 key: ${pqc.registered ? "registered" : "not registered (run: register)"}`);
  const w = await fetchEvmWindow({ rest: NETWORK.rest, address: account.cosmos });
  console.log(w.found
    ? `window: ${w.live ? "live" : "not usable"}; ${w.remainingBlocks} blocks, ${w.remainingTxs} txs, ${w.remainingValue} uqor left; targets ${w.allowedTargets.join(", ") || "any"}`
    : "window: none (publish opens one)");
}

async function register(): Promise<void> {
  const account = await botAccount();
  const pqc = await fetchPqcStatus({ rest: NETWORK.rest, address: account.cosmos });
  if (pqc.registered) return console.log("The bot's ML-DSA-87 key is already registered.");
  const proofOfPossession = signProofOfPossession({ chainId: NETWORK.chainId, account: account.cosmos, keypair: account.pqc });
  const msg = buildRegisterPqcKeyMsg(account.cosmos, { pqcKeypair: account.pqc, proofOfPossession });
  console.log(`registered: ${await broadcastNative(account, "classical", [msg])}`);
}

async function publishCommand(file: string | undefined): Promise<void> {
  if (!file) throw new Error("Usage: publisher publish <approval.json>");
  const approval = parseApproval(JSON.parse(readFileSync(resolve(process.env.INIT_CWD ?? process.cwd(), file), "utf8")));
  const account = await botAccount();
  const { hash, receipt } = await publish(account, approval, PLAN, process.env.PLIMSOLL_ADDRESS ?? "");
  const log = receipt.logs.map((l) => { try { return decodeEventLog({ abi: PLIMSOLL_ABI, ...l }); } catch { return null; } }).find((e) => e?.eventName === "EpochPublished");
  console.log(`published epoch ${approval.epoch}: ${hash} (block ${receipt.blockNumber}, gas used ${receipt.gasUsed})`);
  if (log?.eventName === "EpochPublished") {
    const { solvent, ratioQorBps, ratioFusdBps } = log.args;
    console.log(`${solvent ? "SOLVENT" : "SHORTFALL"}: QOR ${Number(ratioQorBps) / 100}% of liabilities, fUSD ${Number(ratioFusdBps) / 100}%`);
  }
}

const [cmd, arg] = process.argv.slice(2);
const commands: Record<string, () => Promise<void>> = { status, register, publish: () => publishCommand(arg) };
const run = commands[cmd ?? "status"];
if (!run) {
  console.error(`Unknown command "${cmd}". Use: status | register | publish <approval.json>`);
  process.exit(1);
}
run().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
