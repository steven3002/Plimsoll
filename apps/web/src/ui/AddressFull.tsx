import { nativeAddress } from "bowline";
import { getAddress } from "viem";

/** A full address in groups of four, with its qor1 form, so it can be compared character by character. */
export function AddressFull({ address }: { address: string }) {
  const evm = getAddress(address);
  const groups = evm.slice(2).match(/.{1,4}/g) ?? [];
  return (
    <span className="address">
      <code>0x {groups.join(" ")}</code>
      <small>{nativeAddress(evm)}</small>
    </span>
  );
}
