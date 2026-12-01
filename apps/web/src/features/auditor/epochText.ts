import { approvalText } from "bowline";
import { encodeAbiParameters, keccak256, type Hex } from "viem";

import { APP } from "../reserves/reserveText.js";

/** keccak256(abi.encode(liabQor, liabFusd)), as the contract computes it. */
export function liabilitiesHash(liabQor: bigint, liabFusd: bigint): Hex {
  return keccak256(encodeAbiParameters([{ type: "uint256" }, { type: "uint256" }], [liabQor, liabFusd]));
}

/** `plimsoll-v1|epoch|9800|<contract>|<auditor>|<epoch>|<root>|<liabilitiesHash>|<expiresAt>|<nonce>` */
export function epochText(
  contract: string,
  auditor: string,
  epoch: bigint,
  root: Hex,
  liabQor: bigint,
  liabFusd: bigint,
  expiresAt: bigint,
  nonce: bigint,
): string {
  return approvalText(APP, "epoch", [
    { kind: "address", value: contract },
    { kind: "address", value: auditor },
    { kind: "uint256", value: epoch },
    { kind: "bytes32", value: root },
    { kind: "bytes32", value: liabilitiesHash(liabQor, liabFusd) },
    { kind: "uint256", value: expiresAt },
    { kind: "uint256", value: nonce },
  ]);
}
