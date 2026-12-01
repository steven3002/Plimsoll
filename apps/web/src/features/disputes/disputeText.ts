import { approvalText } from "bowline";
import type { Hex } from "viem";

import { APP } from "../reserves/reserveText.js";

/** `plimsoll-v1|dispute|9800|<contract>|<account>|<epoch>|<leafHash>|<nonce>` */
export function disputeText(contract: string, account: string, epoch: bigint, leafHash: Hex, nonce: bigint): string {
  return approvalText(APP, "dispute", [
    { kind: "address", value: contract },
    { kind: "address", value: account },
    { kind: "uint256", value: epoch },
    { kind: "bytes32", value: leafHash },
    { kind: "uint256", value: nonce },
  ]);
}
