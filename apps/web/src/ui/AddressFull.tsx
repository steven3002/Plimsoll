import { nativeAddress } from "bowline";
import { getAddress } from "viem";

import { explorerAddress, OutLink } from "./Explorer.js";

/** A full address in groups of four, with its qor1 form, so it can be compared character by character. Groups wrap, never the page. */
export function AddressFull({ address, link = false }: { address: string; link?: boolean }) {
  const evm = getAddress(address);
  const groups = evm.slice(2).match(/.{1,4}/g) ?? [];
  return (
    <span className="address inline-flex min-w-0 max-w-full flex-col gap-0.5">
      <code className="mono flex flex-wrap gap-x-[0.45em] text-[14px] text-ink">
        <span>0x</span>
        {groups.map((g, i) => <span key={i}>{g}</span>)}
      </code>
      <small className="mono break-all text-[12px] text-muted">{nativeAddress(evm)}</small>
      {link && <span className="text-sm"><OutLink href={explorerAddress(evm)}>View on the explorer</OutLink></span>}
    </span>
  );
}
