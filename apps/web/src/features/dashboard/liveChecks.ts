import { useQuery } from "@tanstack/react-query";
import { keyStatus } from "bowline";
import { erc20Abi, keccak256, type Address, type Hex, type PublicClient } from "viem";
import { usePublicClient } from "wagmi";

import { CHAIN_ID } from "../../chain/rest.js";
import type { LiveReserves } from "./epochStats.js";

const WEI_PER_UQOR = 10n ** 12n;

export interface LiveChecks extends LiveReserves {
  /** keccak256 of the auditor's registered ML-DSA-87 key right now, or null when it has none. */
  auditorKeyHash: Hex | null;
}

type Reader = Pick<PublicClient, "getBalance" | "readContract">;

/**
 * Reads, from the chain, what the contract would read if it published an epoch now: each reserve's QOR (as uqor,
 * summed before rounding down, like the contract) and fUSD, and the auditor's current key. Any failed read rejects:
 * a partial answer is never shown as a state.
 */
export async function readLive(client: Reader, reserves: readonly Address[], fusd: Address, auditor: Address): Promise<LiveChecks> {
  const balances = await Promise.all(
    reserves.map(async (reserve) => ({
      wei: await client.getBalance({ address: reserve }),
      fusd: (await client.readContract({ address: fusd, abi: erc20Abi, functionName: "balanceOf", args: [reserve] })) as bigint,
    })),
  );
  const status = await keyStatus(client, auditor);
  return {
    qor: balances.reduce((sum, b) => sum + b.wei, 0n) / WEI_PER_UQOR,
    fusd: balances.reduce((sum, b) => sum + b.fusd, 0n),
    auditorKeyHash: status.registered ? keccak256(status.pubkey) : null,
  };
}

export function useLiveChecks(reserves: readonly Address[] | undefined, fusd: Address | undefined, auditor: Address | undefined) {
  const client = usePublicClient({ chainId: CHAIN_ID });
  return useQuery({
    queryKey: ["plimsoll-live", reserves, fusd, auditor],
    queryFn: () => readLive(client as Reader, reserves!, fusd!, auditor!),
    enabled: Boolean(client && reserves && fusd && auditor),
    refetchInterval: 30_000,
    retry: 1,
  });
}
