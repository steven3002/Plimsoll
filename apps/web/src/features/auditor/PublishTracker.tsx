import { CircleCheck, Clock } from "lucide-react";
import { useEffect, useState } from "react";
import { useReadContract } from "wagmi";

import { CHAIN_ID } from "../../chain/rest.js";
import { plimsollAbi } from "../../chain/generated/contracts.js";
import { epochView, formatAge, shortfalls, type EpochTuple } from "../dashboard/epochStats.js";
import { formatUtc } from "../dashboard/loadLine.js";

/** After signing: waits on `epochCount` until the publisher bot has published the epoch, then shows its verdict. No deadline is invented. */
export function PublishTracker({ contract, epoch, since }: { contract: `0x${string}`; epoch: bigint; since: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const count = useReadContract({ address: contract, abi: plimsollAbi, functionName: "epochCount", chainId: CHAIN_ID, query: { refetchInterval: 15_000 } });
  const published = count.data !== undefined && count.data >= epoch;
  const e = useReadContract({ address: contract, abi: plimsollAbi, functionName: "epochs", args: [epoch], chainId: CHAIN_ID, query: { enabled: published } });

  if (published && e.data) {
    const v = epochView(epoch, e.data as unknown as EpochTuple, 0n);
    const short = shortfalls(v);
    const verdict = v.solvent && short.length === 0 ? "SOLVENT" : `SHORTFALL in ${short.join(" and ")}`;
    return (
      <p role="status" className="mt-4 flex items-start gap-2 rounded-[14px] bg-ok-tint px-4 py-3 font-semibold text-ok">
        <CircleCheck size={20} aria-hidden className="mt-0.5 shrink-0" /> Epoch {epoch.toString()} published {formatUtc(v.publishedAt)}: {verdict}.
      </p>
    );
  }
  return (
    <p role="status" className="mt-4 flex items-start gap-2 rounded-[14px] bg-check-tint px-4 py-3 text-check">
      <Clock size={20} aria-hidden className="mt-0.5 shrink-0" />
      <span>Waiting for the publisher bot to publish epoch {epoch.toString()}… <span className="text-[13px]">({formatAge(Math.floor((now - since) / 1000))} so far{count.isError ? "; the last check of QoreChain failed, retrying" : ""})</span></span>
    </p>
  );
}
