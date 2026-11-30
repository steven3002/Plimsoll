import { encodeAbiParameters, keccak256, type Hex } from "viem";

export const LEAF_DOMAIN = "plimsoll-leaf-v1";

/** One customer's entry: balances in uqor (QOR) and in fUSD's 6-decimal units, plus a 32-byte salt. */
export interface Entry {
  accountId: string;
  balanceQor: bigint;
  balanceFusd: bigint;
  salt: Hex;
}

/** keccak256(abi.encode("plimsoll-leaf-v1", epoch, accountId, balanceQor, balanceFusd, salt)) */
export function leafHash(epoch: bigint, entry: Entry): Hex {
  if (entry.balanceQor < 0n || entry.balanceFusd < 0n) throw new Error("Balances must not be negative.");
  if (!/^0x[0-9a-fA-F]{64}$/.test(entry.salt)) throw new Error("The salt must be 32 bytes of hex.");
  return keccak256(
    encodeAbiParameters(
      [{ type: "string" }, { type: "uint256" }, { type: "string" }, { type: "uint256" }, { type: "uint256" }, { type: "bytes32" }],
      [LEAF_DOMAIN, epoch, entry.accountId, entry.balanceQor, entry.balanceFusd, entry.salt],
    ),
  );
}
