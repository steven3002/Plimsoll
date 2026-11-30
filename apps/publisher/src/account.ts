import { StargateClient } from "@cosmjs/stargate";
import { EthNativeSigner, deriveUnifiedAccount, type UnifiedAccount } from "@qorechain/sdk";

export const NETWORK = {
  chainId: "qorechain-diana",
  evmChainId: 9800,
  rest: "https://api-testnet.qore.host",
  rpc: "https://rpc-testnet.qore.host",
  evmRpc: "https://evm-testnet.qore.host",
} as const;

type Messages = Parameters<EthNativeSigner["sign"]>[0]["messages"];

/** The bot's own account: index 0 of PUBLISHER_MNEMONIC (kept in this package's local .env, never committed). */
export async function botAccount(): Promise<UnifiedAccount> {
  const mnemonic = process.env.PUBLISHER_MNEMONIC?.trim();
  if (!mnemonic) throw new Error("Set PUBLISHER_MNEMONIC in apps/publisher/.env (see .env.example).");
  return deriveUnifiedAccount(mnemonic, 0);
}

async function sequence(address: string): Promise<{ accountNumber: bigint; sequence: bigint }> {
  const res = await fetch(`${NETWORK.rest}/cosmos/auth/v1beta1/accounts/${address}`);
  if (res.status === 404) throw new Error(`${address} does not exist on chain yet: send it some QOR first.`);
  if (!res.ok) throw new Error(`Reading the account failed: HTTP ${res.status}.`);
  const body = (await res.json()) as { account?: Record<string, unknown> };
  const acc = (body.account?.base_account ?? body.account ?? {}) as Record<string, string>;
  return { accountNumber: BigInt(acc.account_number ?? "0"), sequence: BigInt(acc.sequence ?? "0") };
}

/** Signs and broadcasts native-lane messages from the bot's account; resolves once the transaction is in a block. */
export async function broadcastNative(account: UnifiedAccount, mode: "hybrid" | "classical", messages: Messages): Promise<string> {
  const { accountNumber, sequence: seq } = await sequence(account.cosmos);
  const signer = new EthNativeSigner(account, { signMode: mode, rest: NETWORK.rest });
  const transport = await StargateClient.connect(NETWORK.rpc);
  try {
    const res = await signer.signAndBroadcast(transport, {
      chainId: NETWORK.chainId,
      accountNumber,
      sequence: seq,
      fee: { amount: [{ denom: "uqor", amount: "100000" }], gas: "800000" },
      messages,
    });
    if (res.code !== 0) throw new Error(`The chain refused the transaction (code ${res.code}): ${res.rawLog ?? ""}`);
    return res.transactionHash;
  } finally {
    transport.disconnect();
  }
}
