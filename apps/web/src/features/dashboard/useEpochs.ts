import type { Address } from "viem";
import { useReadContracts } from "wagmi";

import { CHAIN_ID } from "../../chain/rest.js";
import { plimsollAbi } from "../../chain/generated/contracts.js";
import { epochView, failedReads, type EpochTuple, type EpochView } from "./epochStats.js";

const HISTORY = 10;
const base = { abi: plimsollAbi, chainId: CHAIN_ID } as const;

export interface Head {
  count: bigint;
  auditor: Address;
  publisher: Address;
  exchangeId: string;
  reserves: readonly Address[];
  fusd: Address;
  pinned: string;
}

export type EpochsState =
  | { status: "loading" }
  | { status: "error"; retry: () => void }
  | { status: "ready"; head: Head; epochs: EpochView[]; retry: () => void };

/**
 * The dashboard's reads: the contract's header and the latest 10 epochs with their dispute counts (plus `extra`,
 * an older epoch someone asked for). Any failed read makes the whole answer an error: a partial answer is never a state.
 */
export function useEpochs(contract: Address, extra?: bigint): EpochsState {
  const head = useReadContracts({
    contracts: ["epochCount", "auditor", "publisher", "exchangeId", "reserves", "fusd", "auditorKeyHash"].map((functionName) => ({ ...base, address: contract, functionName })),
  });
  const [count, auditor, publisher, exchangeId, reserves, fusd, pinned] = (head.data ?? []).map((r) => r.result) as [bigint?, Address?, Address?, string?, (readonly Address[])?, Address?, string?];
  const numbers = count ? Array.from({ length: Math.min(Number(count), HISTORY) }, (_, i) => count - BigInt(i)) : [];
  if (count && extra !== undefined && extra >= 1n && extra <= count && !numbers.includes(extra)) numbers.push(extra);
  const details = useReadContracts({
    contracts: numbers.flatMap((n) => [
      { ...base, address: contract, functionName: "epochs", args: [n] } as const,
      { ...base, address: contract, functionName: "disputeCount", args: [n] } as const,
    ]),
    query: { enabled: numbers.length > 0 },
  });
  const retry = () => {
    void head.refetch();
    if (numbers.length > 0) void details.refetch();
  };

  if (head.isLoading || (numbers.length > 0 && details.isLoading)) return { status: "loading" };
  if (head.error || failedReads(head.data) || (numbers.length > 0 && (details.error || failedReads(details.data)))) return { status: "error", retry };
  const epochs = numbers.flatMap((n, i) => {
    const t = details.data?.[2 * i]?.result as EpochTuple | undefined;
    const d = details.data?.[2 * i + 1]?.result as bigint | undefined;
    return t ? [epochView(n, t, d ?? 0n)] : [];
  });
  return { status: "ready", head: { count: count!, auditor: auditor!, publisher: publisher!, exchangeId: exchangeId!, reserves: reserves!, fusd: fusd!, pinned: pinned! }, epochs, retry };
}
