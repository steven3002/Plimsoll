import { evmWindowStatus } from "@qorechain/evm";

/** QoreChain testnet REST, called straight from the browser: it answers with `Access-Control-Allow-Origin: *`. */
export const REST = "https://api-testnet.qore.host";

/** The account's EVM authorisation window. */
export function windowStatus(address: string) {
  return evmWindowStatus({ rest: REST, address });
}

/** The account's bank balance of one denomination, in base units (0 when it holds none). */
export async function bankBalance(qorAddress: string, denom: string): Promise<bigint> {
  const res = await fetch(`${REST}/cosmos/bank/v1beta1/balances/${qorAddress}`);
  if (!res.ok) throw new Error(`Reading the balance failed: HTTP ${res.status}.`);
  const body = (await res.json()) as { balances?: { denom: string; amount: string }[] };
  return BigInt(body.balances?.find((b) => b.denom === denom)?.amount ?? "0");
}

/** The EVM chain Plimsoll runs on; every read and write is pinned to it, whatever network the wallet is on. */
export const CHAIN_ID = 9800;
