import { describe, expect, it } from "vitest";
import { ContractFunctionExecutionError, ContractFunctionRevertedError, encodeErrorResult, UserRejectedRequestError, type Abi } from "viem";

import { plimsollAbi } from "../src/chain/generated/contracts.js";
import { contractRefusal, refusal, type Action } from "../src/ui/refusals.js";

function reverted(errorName: string, args: readonly unknown[] = []) {
  const abi = plimsollAbi as Abi;
  const data = encodeErrorResult({ abi, errorName, args } as Parameters<typeof encodeErrorResult>[0]);
  const cause = new ContractFunctionRevertedError({ abi, data, functionName: "publishEpoch" });
  return new ContractFunctionExecutionError(cause, { abi, functionName: "publishEpoch", args: [] });
}

const cases: [string, readonly unknown[], Action, string][] = [
  ["WrongEpoch", [8n, 9n], "epoch", "Epoch 8 is next; this approval is for epoch 9."],
  ["WrongAuditorKey", [], "epoch", "This epoch isn't signed by the registered auditor."],
  ["BadSignature", [], "epoch", "This epoch isn't signed by the registered auditor."],
  ["PossessionNotProven", [], "reserve", "This reserve account has no proven post-quantum key yet. Send one transaction from QoreX first."],
  ["KeyNotRegistered", [], "reserve", "This reserve account has no proven post-quantum key yet. Send one transaction from QoreX first."],
  ["TooManyReserves", [], "reserve", "Plimsoll tracks at most 20 reserve accounts."],
  ["AlreadyDisputed", [7n], "dispute", "You've already disputed epoch 7."],
  ["NotAdmin", [], "reserve", "Only the exchange admin who deployed Plimsoll can add reserves."],
  ["UnknownEpoch", [3n], "dispute", "Epoch 3 hasn't been published."],
];

describe("refusals", () => {
  it.each(cases)("%s on %s", (name, args, action, message) => {
    expect(refusal(reverted(name, args), action)).toBe(message);
  });

  it("gives every contract error a specific message", () => {
    const errors = (plimsollAbi as Abi).filter((x) => x.type === "error").map((x) => (x as { name: string }).name);
    expect(errors.length).toBeGreaterThan(10);
    for (const name of errors) expect(contractRefusal(name, [1n, 2n], "epoch")).not.toMatch(/refused this/);
  });

  it("explains a declined wallet request", () => {
    expect(refusal(new UserRejectedRequestError(new Error("no")), "dispute")).toBe("You declined the request in your wallet.");
  });
});
