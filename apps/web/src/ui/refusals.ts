import { BaseError, ContractFunctionRevertedError, UserRejectedRequestError } from "viem";

export type Action = "reserve" | "epoch" | "dispute";

/** Plain-English messages for the contract's refusals and the wallet's, per action. */
export function refusal(err: unknown, action: Action): string {
  if (err instanceof BaseError) {
    if (err.walk((e) => e instanceof UserRejectedRequestError)) return "You declined the request in your wallet.";
    const revert = err.walk((e) => e instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError && revert.data) {
      return contractRefusal(revert.data.errorName, (revert.data.args ?? []) as readonly unknown[], action);
    }
    return err.shortMessage;
  }
  return err instanceof Error ? err.message : String(err);
}

export function contractRefusal(name: string, args: readonly unknown[], action: Action): string {
  switch (name) {
    case "WrongEpoch":
      return `Epoch ${args[0]} is next; this approval is for epoch ${args[1]}.`;
    case "WrongAuditorKey":
      return "This epoch isn't signed by the registered auditor.";
    case "BadSignature":
    case "BadSignatureLength":
      if (action === "epoch") return "This epoch isn't signed by the registered auditor.";
      if (action === "reserve") return "This approval isn't signed by the reserve account's own post-quantum key.";
      return "This dispute isn't signed by your account's post-quantum key.";
    case "KeyNotRegistered":
    case "PossessionNotProven":
    case "UnsupportedAlgorithm":
      if (action === "reserve") return "This reserve account has no proven post-quantum key yet. Send one transaction from QoreX first.";
      if (action === "epoch") return "The auditor's account has no proven post-quantum key.";
      return "Your account has no proven post-quantum key yet. Send one transaction from QoreX first.";
    case "TooManyReserves":
      return "Plimsoll tracks at most 20 reserve accounts.";
    case "AlreadyReserve":
      return "This account is already a registered reserve.";
    case "AlreadyDisputed":
      return `You've already disputed epoch ${args[0]}.`;
    case "UnknownEpoch":
      return `Epoch ${args[0]} hasn't been published.`;
    case "NonceUsed":
      return "This signature was already used. Sign again to get a fresh one.";
    case "NotAdmin":
      return "Only the exchange admin who deployed Plimsoll can add reserves.";
    case "NotPublisher":
      return "Only the publisher bot named at deployment can publish epochs.";
    case "PrecompileInactive":
    case "PrecompileCallFailed":
      return "QoreChain's post-quantum check is unavailable right now, so nothing was changed.";
    case "ReservedPrefix":
      return "That text can't be signed: it starts with a QoreChain signing prefix.";
    case "Expired":
      return action === "reserve"
        ? "This approval has expired. Ask the reserve account to sign again."
        : "This approval has expired. The auditor must sign the epoch again.";
    case "RolesNotSeparate":
      return "The auditor must be a different account from the publisher bot and from the deployer.";
    case "FusdNotContract":
      return "The fUSD address is not a token contract.";
    case "BadExchangeId":
      return "The exchange id must be 1 to 32 characters, without a \"|\".";
    case "ZeroAddress":
      return "The auditor, publisher and fUSD addresses must not be zero.";
    case "StringsInsufficientHexLength":
      return "The contract couldn't build the text to sign; nothing was changed.";
    default:
      return `The contract refused this (${name}).`;
  }
}

/** What the page says when QoreChain can't be read: never a raw network error, never a success. */
export const COULD_NOT_CHECK = "Couldn't read QoreChain testnet just now, so nothing here has been checked. Try again in a moment.";
