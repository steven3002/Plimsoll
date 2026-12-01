import { approvalText } from "bowline";

export const APP = "plimsoll-v1";

/** A fresh 64-bit nonce for a signed text; the contract refuses one it has already seen for the same signer. */
export function newNonce(): bigint {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return bytes.reduce((n, b) => (n << 8n) | BigInt(b), 0n);
}

/** The unix second `seconds` from now, the latest moment a signed approval may still be used. */
export function expiresIn(seconds: number): bigint {
  return BigInt(Math.floor(Date.now() / 1000) + seconds);
}

/** `plimsoll-v1|reserve|9800|<contract>|<reserve>|<exchangeId>|<expiresAt>|<nonce>` */
export function reserveText(contract: string, reserve: string, exchangeId: string, expiresAt: bigint, nonce: bigint): string {
  return approvalText(APP, "reserve", [
    { kind: "address", value: contract },
    { kind: "address", value: reserve },
    { kind: "string", value: exchangeId },
    { kind: "uint256", value: expiresAt },
    { kind: "uint256", value: nonce },
  ]);
}
