import { describe, it } from "node:test";

import { createPreVerifiedSigner, installPqcMocks, PQC_KEY_STATUS_ADDRESS, PQC_VERIFY_ADDRESS } from "bowline/testing";
import { artifacts, network } from "hardhat";
import { getAddress, keccak256, toHex, type Address } from "viem";

const CHAIN = "qorechain-diana";
const FUSD: Address = "0x00000000000000000000000000000000000f05d0";
const BALANCE_OF_RUNTIME = "0x6004355460005260206000f3";

// An inactive precompile answers with empty return data (no code at the address): every check must revert.
describe("Plimsoll fails closed when a precompile is inactive", () => {
  async function deployed() {
    const { viem, provider } = await network.create();
    await installPqcMocks({ provider, artifacts });
    await provider.request({ method: "hardhat_setCode", params: [FUSD, BALANCE_OF_RUNTIME] });
    const [admin, auditorW, publisherW, reserveW] = await viem.getWalletClients();
    const auditor = await createPreVerifiedSigner({ walletClient: admin, signer: auditorW.account.address, seed: new Uint8Array(32).fill(1) });
    const reserve = await createPreVerifiedSigner({ walletClient: admin, signer: reserveW.account.address, seed: new Uint8Array(32).fill(2) });
    const plimsoll = await viem.deployContract("Plimsoll", ["demo-exchange", auditorW.account.address, publisherW.account.address, FUSD]);
    const expiresAt = BigInt((await (await viem.getPublicClient()).getBlock()).timestamp) + 3600n;
    const reserveSig = (await reserve.sign(CHAIN, await plimsoll.read.reserveText([reserve.signer, expiresAt, 1n]))).signatureHex;
    const remove = (at: Address) => provider.request({ method: "hardhat_setCode", params: [at, "0x"] });
    return { viem, plimsoll, auditor, reserve, reserveSig, expiresAt, remove, auditorW, publisherW, asPublisher: { account: publisherW.account } };
  }

  it("refuses deployment when pqcKeyStatus is inactive", async () => {
    const { viem, plimsoll, remove, auditorW, publisherW } = await deployed();
    await remove(PQC_KEY_STATUS_ADDRESS);
    await viem.assertions.revertWithCustomErrorWithArgs(
      viem.deployContract("Plimsoll", ["demo-exchange", auditorW.account.address, publisherW.account.address, FUSD]),
      plimsoll,
      "PrecompileInactive",
      [getAddress(PQC_KEY_STATUS_ADDRESS)],
    );
  });

  it("refuses a reserve when pqcVerify or pqcKeyStatus is inactive", async () => {
    const { viem, plimsoll, reserve, reserveSig, expiresAt, remove } = await deployed();
    await remove(PQC_VERIFY_ADDRESS);
    await viem.assertions.revertWithCustomErrorWithArgs(
      plimsoll.write.addReserve([reserve.signer, expiresAt, 1n, reserveSig]),
      plimsoll,
      "PrecompileInactive",
      [getAddress(PQC_VERIFY_ADDRESS)],
    );
    await remove(PQC_KEY_STATUS_ADDRESS);
    await viem.assertions.revertWithCustomErrorWithArgs(
      plimsoll.write.addReserve([reserve.signer, expiresAt, 1n, reserveSig]),
      plimsoll,
      "PrecompileInactive",
      [getAddress(PQC_KEY_STATUS_ADDRESS)],
    );
  });

  it("refuses an epoch when pqcVerify is inactive", async () => {
    const { viem, plimsoll, auditor, remove, asPublisher } = await deployed();
    const root = keccak256(toHex("root"));
    const expiresAt = BigInt((await (await viem.getPublicClient()).getBlock()).timestamp) + 3600n;
    const sig = (await auditor.sign(CHAIN, await plimsoll.read.epochText([1n, root, 0n, 0n, expiresAt, 1n]))).signatureHex;
    await remove(PQC_VERIFY_ADDRESS);
    await viem.assertions.revertWithCustomErrorWithArgs(
      plimsoll.write.publishEpoch([1n, root, 0n, 0n, expiresAt, 1n, sig], asPublisher),
      plimsoll,
      "PrecompileInactive",
      [getAddress(PQC_VERIFY_ADDRESS)],
    );
  });
});
