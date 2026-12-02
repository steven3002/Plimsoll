import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { createPreVerifiedSigner, installPqcMocks, type PreVerifiedSigner } from "bowline/testing";
import { artifacts, network } from "hardhat";
import { getAddress, keccak256, numberToHex, toHex, type Address, type Hex } from "viem";

type Vectors = {
  reserve: { contract: string; reserve: string; exchangeId: string; expiresAt: string; nonce: string; text: string }[];
  epoch: { contract: string; auditor: string; epoch: string; root: string; liabQor: string; liabFusd: string; expiresAt: string; nonce: string; liabilitiesHash: string; text: string }[];
  dispute: { contract: string; account: string; epoch: string; leafHash: string; nonce: string; text: string }[];
};
const vectors: Vectors = JSON.parse(readFileSync(new URL("../vectors/texts.json", import.meta.url), "utf8"));

const CHAIN = "qorechain-diana";
const EXCHANGE = "demo-exchange";
const UQOR = 10n ** 12n;
// A balanceOf stand-in for fUSD: returns storage slot `account` for any call (PUSH1 4 CALLDATALOAD SLOAD ... RETURN).
const BALANCE_OF_RUNTIME: Hex = "0x6004355460005260206000f3";
const FUSD: Address = "0x00000000000000000000000000000000000f05d0";
const seed = (n: number) => new Uint8Array(32).fill(n);

async function setup(exchangeId = EXCHANGE) {
  const { viem, provider } = await network.create();
  await installPqcMocks({ provider, artifacts });
  await provider.request({ method: "hardhat_setCode", params: [FUSD, BALANCE_OF_RUNTIME] });
  const [admin, auditorW, publisherW, reserveA, reserveB, customer, other] = await viem.getWalletClients();
  const key = (who: Address, n: number) => createPreVerifiedSigner({ walletClient: admin, signer: who, seed: seed(n) });
  const auditor = await key(auditorW.account.address, 1);
  const plimsoll = await viem.deployContract("Plimsoll", [exchangeId, auditorW.account.address, publisherW.account.address, FUSD]);
  const asPublisher = { account: publisherW.account };

  const setQor = (who: Address, uqor: bigint) =>
    provider.request({ method: "hardhat_setBalance", params: [who, numberToHex(uqor * UQOR)] });
  const setFusd = (who: Address, units: bigint) =>
    provider.request({ method: "hardhat_setStorageAt", params: [FUSD, numberToHex(BigInt(who)), numberToHex(units, { size: 32 })] });

  const chainClient = await viem.getPublicClient();
  const expiryIn = async (seconds = 3600) => BigInt((await chainClient.getBlock()).timestamp) + BigInt(seconds);
  const warp = async (seconds: number) => {
    await provider.request({ method: "evm_increaseTime", params: [seconds] });
    await provider.request({ method: "evm_mine", params: [] });
  };

  async function reserveApproval(signer: PreVerifiedSigner, nonce = 1n, expiresAt?: bigint) {
    const exp = expiresAt ?? (await expiryIn(86_400));
    const { signatureHex } = await signer.sign(CHAIN, await plimsoll.read.reserveText([signer.signer, exp, nonce]));
    return [signer.signer, exp, nonce, signatureHex] as const;
  }
  async function addReserve(signer: PreVerifiedSigner, nonce = 1n, expiresAt?: bigint) {
    return plimsoll.write.addReserve(await reserveApproval(signer, nonce, expiresAt));
  }
  async function epochApproval(epoch: bigint, liabQor: bigint, liabFusd: bigint, nonce = epoch, by = auditor, expiresAt?: bigint) {
    const root = keccak256(toHex(`root-${epoch}`));
    const exp = expiresAt ?? (await expiryIn(3600));
    const text = await plimsoll.read.epochText([epoch, root, liabQor, liabFusd, exp, nonce]);
    const { signatureHex } = await by.sign(CHAIN, text);
    return [epoch, root, liabQor, liabFusd, exp, nonce, signatureHex] as const;
  }
  const publish = async (epoch: bigint, liabQor: bigint, liabFusd: bigint, nonce = epoch) =>
    plimsoll.write.publishEpoch(await epochApproval(epoch, liabQor, liabFusd, nonce), asPublisher);

  async function twoReserves() {
    const a = await key(reserveA.account.address, 3);
    const b = await key(reserveB.account.address, 4);
    await addReserve(a);
    await addReserve(b);
    return { a, b };
  }
  return { viem, provider, plimsoll, auditor, key, addReserve, reserveApproval, epochApproval, publish, twoReserves, setQor, setFusd, asPublisher, admin, auditorW, publisherW, reserveA, reserveB, customer, other, expiryIn, warp, chainClient };
}

describe("Plimsoll: deployment", () => {
  it("pins the auditor's possession-proven key hash", async () => {
    const { plimsoll, auditor, admin } = await setup();
    assert.equal(await plimsoll.read.auditorKeyHash(), auditor.keyHash);
    assert.equal(await plimsoll.read.admin(), getAddress(admin.account.address));
  });

  it("refuses an auditor key that is unregistered, unproven or not ML-DSA-87", async () => {
    const { viem, plimsoll, auditor, auditorW, publisherW } = await setup();
    const args = [EXCHANGE, auditorW.account.address, publisherW.account.address, FUSD] as const;
    await auditor.setStatus({ possessionProven: false });
    await viem.assertions.revertWithCustomError(viem.deployContract("Plimsoll", [...args]), plimsoll, "PossessionNotProven");
    await auditor.setStatus({ possessionProven: true, registered: false });
    await viem.assertions.revertWithCustomError(viem.deployContract("Plimsoll", [...args]), plimsoll, "KeyNotRegistered");
    await auditor.setStatus({ registered: true, algorithmId: 2 });
    await viem.assertions.revertWithCustomErrorWithArgs(viem.deployContract("Plimsoll", [...args]), plimsoll, "UnsupportedAlgorithm", [2]);
  });

  it("refuses an empty exchange id, a '|' in it, and zero addresses", async () => {
    const { viem, plimsoll, auditorW, publisherW } = await setup();
    const deploy = (id: string, fusd: Address = FUSD) => viem.deployContract("Plimsoll", [id, auditorW.account.address, publisherW.account.address, fusd]);
    await viem.assertions.revertWithCustomError(deploy(""), plimsoll, "BadExchangeId");
    await viem.assertions.revertWithCustomError(deploy("a|b"), plimsoll, "BadExchangeId");
    await viem.assertions.revertWithCustomError(deploy(EXCHANGE, "0x0000000000000000000000000000000000000000"), plimsoll, "ZeroAddress");
  });
});

describe("Plimsoll: reserves", () => {
  it("adds a reserve on its own approval and lists it", async () => {
    const { viem, plimsoll, key, addReserve, reserveA } = await setup();
    const a = await key(reserveA.account.address, 3);
    await viem.assertions.emitWithArgs(addReserve(a), plimsoll, "ReserveAdded", [getAddress(a.signer), a.keyHash]);
    assert.deepEqual(await plimsoll.read.reserves(), [getAddress(a.signer)]);
  });

  it("refuses a forged approval, a non-admin caller and a second registration", async () => {
    const { viem, plimsoll, key, addReserve, reserveApproval, expiryIn, reserveA, other } = await setup();
    const a = await key(reserveA.account.address, 3);
    const thief = await key(other.account.address, 9);
    const exp = await expiryIn(600);
    const forged = await thief.sign(CHAIN, await plimsoll.read.reserveText([a.signer, exp, 1n]));
    await viem.assertions.revertWithCustomError(plimsoll.write.addReserve([a.signer, exp, 1n, forged.signatureHex]), plimsoll, "BadSignature");
    const [, , , signatureHex] = await reserveApproval(a, 1n, exp);
    await viem.assertions.revertWithCustomError(plimsoll.write.addReserve([a.signer, exp, 1n, signatureHex], { account: other.account }), plimsoll, "NotAdmin");
    await addReserve(a);
    await viem.assertions.revertWithCustomErrorWithArgs(addReserve(a, 2n), plimsoll, "AlreadyReserve", [getAddress(a.signer)]);
  });

  it("refuses a reserve whose key has no proof of possession", async () => {
    const { viem, plimsoll, key, addReserve, reserveA } = await setup();
    const a = await key(reserveA.account.address, 3);
    await a.setStatus({ possessionProven: false });
    await viem.assertions.revertWithCustomError(addReserve(a), plimsoll, "PossessionNotProven");
  });

  it("refuses the zero address as a reserve: it has no registered key", async () => {
    const { viem, plimsoll, expiryIn } = await setup();
    const zero: Address = "0x0000000000000000000000000000000000000000";
    const signatureOfTheRightLength = toHex(new Uint8Array(4627));
    await viem.assertions.revertWithCustomError(
      plimsoll.write.addReserve([zero, await expiryIn(600), 1n, signatureOfTheRightLength]),
      plimsoll,
      "KeyNotRegistered",
    );
  });

  it("tracks at most 20 reserves", async () => {
    const { viem, plimsoll, key, addReserve } = await setup();
    for (let i = 0; i < 20; i++) await addReserve(await key(numberToHex(0x1000 + i, { size: 20 }), 20 + i));
    const extra = await key(numberToHex(0x2000, { size: 20 }), 60);
    await viem.assertions.revertWithCustomError(addReserve(extra), plimsoll, "TooManyReserves");
  });
});

describe("Plimsoll: epochs", () => {
  it("publishes a solvent epoch with reserves read on chain", async () => {
    const { viem, plimsoll, twoReserves, setQor, setFusd, epochApproval, asPublisher } = await setup();
    const { a, b } = await twoReserves();
    await setQor(a.signer, 300_000_000n);
    await setQor(b.signer, 100_000_000n);
    await setFusd(a.signer, 900_000_000n);
    await setFusd(b.signer, 300_000_000n);
    const args = await epochApproval(1n, 250_000_000n, 1_200_000_000n);
    await viem.assertions.emitWithArgs(plimsoll.write.publishEpoch(args, asPublisher), plimsoll, "EpochPublished", [1n, args[1], true, 16_000n, 10_000n]);
    const e = await plimsoll.read.epochs([1n]);
    assert.deepEqual(e.slice(0, 9), [args[1], 250_000_000n, 1_200_000_000n, 400_000_000n, 1_200_000_000n, 16_000n, 10_000n, 10_000n, 10_000n]);
    assert.equal(e[9], true);
    assert.equal(await plimsoll.read.epochCount(), 1n);
  });

  it("marks a shortfall per asset", async () => {
    const { plimsoll, twoReserves, setQor, setFusd, publish } = await setup();
    const { a, b } = await twoReserves();
    await setQor(b.signer, 0n);
    await setQor(a.signer, 100n);
    await setFusd(a.signer, 1_000n);
    await publish(1n, 101n, 1_000n);
    let e = await plimsoll.read.epochs([1n]);
    assert.equal(e[9], false);
    assert.deepEqual([e[5], e[6]], [9_900n, 10_000n]);
    await setQor(a.signer, 200n);
    await publish(2n, 100n, 1_001n);
    e = await plimsoll.read.epochs([2n]);
    assert.equal(e[9], false, "a QOR surplus must not cover an fUSD shortfall");
    assert.deepEqual([e[5], e[6]], [20_000n, 9_990n]);
  });

  it("reports a 100% ratio when liabilities are zero", async () => {
    const { plimsoll, publish } = await setup();
    await publish(1n, 0n, 0n);
    const e = await plimsoll.read.epochs([1n]);
    assert.deepEqual([e[5], e[6], e[7], e[8], e[9]], [10_000n, 10_000n, 0n, 0n, true]);
  });

  it("counts only possession-proven reserve keys in the quantum-protected share", async () => {
    const { plimsoll, twoReserves, setQor, setFusd, publish } = await setup();
    const { a, b } = await twoReserves();
    await setQor(a.signer, 300n);
    await setQor(b.signer, 100n);
    await setFusd(a.signer, 1n);
    await setFusd(b.signer, 3n);
    await b.setStatus({ possessionProven: false });
    await publish(1n, 0n, 0n);
    const e = await plimsoll.read.epochs([1n]);
    assert.deepEqual([e[7], e[8]], [7_500n, 2_500n]);
  });

  it("refuses a caller other than the publisher", async () => {
    const { viem, plimsoll, epochApproval, other } = await setup();
    const args = await epochApproval(1n, 0n, 0n);
    await viem.assertions.revertWithCustomError(plimsoll.write.publishEpoch(args, { account: other.account }), plimsoll, "NotPublisher");
  });

  it("refuses a skipped or repeated epoch number", async () => {
    const { viem, plimsoll, epochApproval, publish, asPublisher } = await setup();
    const skip = await epochApproval(2n, 0n, 0n);
    await viem.assertions.revertWithCustomErrorWithArgs(plimsoll.write.publishEpoch(skip, asPublisher), plimsoll, "WrongEpoch", [1n, 2n]);
    const first = await epochApproval(1n, 0n, 0n);
    await plimsoll.write.publishEpoch(first, asPublisher);
    await viem.assertions.revertWithCustomErrorWithArgs(plimsoll.write.publishEpoch(first, asPublisher), plimsoll, "WrongEpoch", [2n, 1n]);
  });

  it("refuses a replayed nonce and altered totals", async () => {
    const { viem, plimsoll, auditorW, epochApproval, publish, asPublisher } = await setup();
    await publish(1n, 0n, 0n, 5n);
    const replay = await epochApproval(2n, 0n, 0n, 5n);
    await viem.assertions.revertWithCustomErrorWithArgs(plimsoll.write.publishEpoch(replay, asPublisher), plimsoll, "NonceUsed", [getAddress(auditorW.account.address), 5n]);
    const [epoch, root, , liabFusd, expiresAt, nonce, sig] = await epochApproval(2n, 1_000n, 0n);
    await viem.assertions.revertWithCustomError(plimsoll.write.publishEpoch([epoch, root, 1n, liabFusd, expiresAt, nonce, sig], asPublisher), plimsoll, "BadSignature");
    await viem.assertions.revertWithCustomError(plimsoll.write.publishEpoch([epoch, root, 1_000n, liabFusd, expiresAt + 1n, nonce, sig], asPublisher), plimsoll, "BadSignature");
  });

  it("refuses an epoch not signed by the pinned auditor key", async () => {
    const { viem, plimsoll, key, other, auditor, epochApproval, asPublisher } = await setup();
    const impostor = await key(other.account.address, 9);
    const forged = await epochApproval(1n, 0n, 0n, 1n, impostor);
    await viem.assertions.revertWithCustomError(plimsoll.write.publishEpoch(forged, asPublisher), plimsoll, "BadSignature");
    const rotated = await key(auditor.signer, 10);
    const args = await epochApproval(1n, 0n, 0n, 1n, rotated);
    await viem.assertions.revertWithCustomError(plimsoll.write.publishEpoch(args, asPublisher), plimsoll, "WrongAuditorKey");
  });
});

describe("Plimsoll: disputes", () => {
  async function disputeSetup() {
    const s = await setup();
    await s.publish(1n, 0n, 0n);
    const customer = await s.key(s.customer.account.address, 5);
    const leaf = keccak256(toHex("leaf"));
    const sign = async (epoch: bigint, nonce: bigint) =>
      (await customer.sign(CHAIN, await s.plimsoll.read.disputeText([s.customer.account.address, epoch, leaf, nonce]))).signatureHex;
    return { ...s, leaf, sign, asCustomer: { account: s.customer.account } };
  }

  it("records one signed dispute per account per epoch", async () => {
    const { viem, plimsoll, leaf, sign, asCustomer, customer } = await disputeSetup();
    await viem.assertions.emitWithArgs(plimsoll.write.fileDispute([1n, leaf, 1n, await sign(1n, 1n)], asCustomer), plimsoll, "Disputed", [1n, getAddress(customer.account.address), leaf]);
    assert.equal(await plimsoll.read.disputeCount([1n]), 1n);
    assert.equal(await plimsoll.read.disputed([1n, customer.account.address]), true);
    await viem.assertions.revertWithCustomErrorWithArgs(plimsoll.write.fileDispute([1n, leaf, 2n, await sign(1n, 2n)], asCustomer), plimsoll, "AlreadyDisputed", [1n]);
  });

  it("refuses an unknown epoch, someone else's signature and a reused nonce", async () => {
    const { viem, plimsoll, leaf, sign, asCustomer, other, publish } = await disputeSetup();
    await viem.assertions.revertWithCustomErrorWithArgs(plimsoll.write.fileDispute([2n, leaf, 1n, await sign(2n, 1n)], asCustomer), plimsoll, "UnknownEpoch", [2n]);
    await viem.assertions.revertWithCustomErrorWithArgs(plimsoll.write.fileDispute([0n, leaf, 1n, await sign(0n, 1n)], asCustomer), plimsoll, "UnknownEpoch", [0n]);
    await viem.assertions.revertWithCustomError(plimsoll.write.fileDispute([1n, leaf, 1n, await sign(1n, 1n)], { account: other.account }), plimsoll, "KeyNotRegistered");
    await plimsoll.write.fileDispute([1n, leaf, 1n, await sign(1n, 1n)], asCustomer);
    await publish(2n, 0n, 0n);
    await viem.assertions.revertWithCustomError(plimsoll.write.fileDispute([2n, leaf, 1n, await sign(2n, 1n)], asCustomer), plimsoll, "NonceUsed");
  });
});

describe("Plimsoll: signed texts", () => {
  it("builds the reserve, epoch and dispute texts of the shared vectors", async () => {
    for (const v of vectors.reserve) {
      const { plimsoll } = await setup(v.exchangeId);
      const text = await plimsoll.read.reserveText([v.reserve as Address, BigInt(v.expiresAt), BigInt(v.nonce)]);
      assert.equal(text, v.text.replace(v.contract.toLowerCase(), plimsoll.address.toLowerCase()));
    }
    const { plimsoll, auditorW } = await setup();
    const here = (t: string, v: { contract: string; auditor?: string }) => {
      const onContract = t.replace(v.contract.toLowerCase(), plimsoll.address.toLowerCase());
      return v.auditor ? onContract.replace(v.auditor.toLowerCase(), auditorW.account.address.toLowerCase()) : onContract;
    };
    for (const v of vectors.epoch) {
      assert.equal(await plimsoll.read.liabilitiesHash([BigInt(v.liabQor), BigInt(v.liabFusd)]), v.liabilitiesHash);
      const text = await plimsoll.read.epochText([BigInt(v.epoch), v.root as Hex, BigInt(v.liabQor), BigInt(v.liabFusd), BigInt(v.expiresAt), BigInt(v.nonce)]);
      assert.equal(text, here(v.text, v));
    }
    for (const v of vectors.dispute) {
      const text = await plimsoll.read.disputeText([v.account as Address, BigInt(v.epoch), v.leafHash as Hex, BigInt(v.nonce)]);
      assert.equal(text, here(v.text, v));
    }
  });
});

describe("Plimsoll: security regressions", () => {
  it("refuses an auditor approval after its expiry and accepts it up to the last second", async () => {
    const { viem, plimsoll, epochApproval, expiryIn, warp, provider, asPublisher } = await setup();
    const stale = await epochApproval(1n, 0n, 0n, 1n, undefined, await expiryIn(100));
    await warp(30 * 24 * 3600);
    await viem.assertions.revertWithCustomErrorWithArgs(plimsoll.write.publishEpoch(stale, asPublisher), plimsoll, "Expired", [stale[4]]);
    assert.equal(await plimsoll.read.epochCount(), 0n);
    const lastSecond = await epochApproval(1n, 0n, 0n, 2n, undefined, await expiryIn(100));
    await provider.request({ method: "evm_setNextBlockTimestamp", params: [Number(lastSecond[4])] });
    await plimsoll.write.publishEpoch(lastSecond, asPublisher);
    assert.equal(await plimsoll.read.epochCount(), 1n);
    const late = await epochApproval(2n, 0n, 0n, 3n, undefined, await expiryIn(100));
    await provider.request({ method: "evm_setNextBlockTimestamp", params: [Number(late[4]) + 1] });
    await viem.assertions.revertWithCustomError(plimsoll.write.publishEpoch(late, asPublisher), plimsoll, "Expired");
  });

  it("refuses a reserve consent after its expiry", async () => {
    const { viem, plimsoll, key, reserveApproval, expiryIn, warp, reserveA } = await setup();
    const a = await key(reserveA.account.address, 3);
    const consent = await reserveApproval(a, 1n, await expiryIn(100));
    await warp(90 * 24 * 3600);
    await viem.assertions.revertWithCustomErrorWithArgs(plimsoll.write.addReserve(consent), plimsoll, "Expired", [consent[1]]);
    assert.deepEqual(await plimsoll.read.reserves(), []);
  });

  it("binds the signer: a dispute signed for one account is refused on another that shares the key", async () => {
    const { viem, plimsoll, key, publish, customer, other } = await setup();
    await publish(1n, 0n, 0n);
    const a = await key(customer.account.address, 7);
    await key(other.account.address, 7);
    const leaf = keccak256(toHex("leaf"));
    const sig = (await a.sign(CHAIN, await plimsoll.read.disputeText([customer.account.address, 1n, leaf, 5n]))).signatureHex;
    await viem.assertions.revertWithCustomError(plimsoll.write.fileDispute([1n, leaf, 5n, sig], { account: other.account }), plimsoll, "BadSignature");
    await plimsoll.write.fileDispute([1n, leaf, 5n, sig], { account: customer.account });
    assert.equal(await plimsoll.read.disputeCount([1n]), 1n);
  });

  it("keeps the auditor, the publisher and the admin apart", async () => {
    const { viem, plimsoll, key, auditorW, publisherW, admin } = await setup();
    await key(admin.account.address, 2);
    await viem.assertions.revertWithCustomError(viem.deployContract("Plimsoll", [EXCHANGE, auditorW.account.address, auditorW.account.address, FUSD]), plimsoll, "RolesNotSeparate");
    await viem.assertions.revertWithCustomError(viem.deployContract("Plimsoll", [EXCHANGE, admin.account.address, publisherW.account.address, FUSD]), plimsoll, "RolesNotSeparate");
  });

  it("refuses an fUSD address that has no code", async () => {
    const { viem, plimsoll, auditorW, publisherW, other } = await setup();
    await viem.assertions.revertWithCustomError(viem.deployContract("Plimsoll", [EXCHANGE, auditorW.account.address, publisherW.account.address, other.account.address]), plimsoll, "FusdNotContract");
  });

  it("stops accepting the old auditor key after a rotation, and the pin stays on the original key", async () => {
    const { viem, plimsoll, key, auditor, epochApproval, asPublisher } = await setup();
    const old = await epochApproval(1n, 0n, 0n, 1n, auditor);
    const rotated = await key(auditor.signer, 10);
    await viem.assertions.revertWithCustomError(plimsoll.write.publishEpoch(old, asPublisher), plimsoll, "BadSignature");
    const fresh = await epochApproval(1n, 0n, 0n, 2n, rotated);
    await viem.assertions.revertWithCustomError(plimsoll.write.publishEpoch(fresh, asPublisher), plimsoll, "WrongAuditorKey");
    assert.equal(await plimsoll.read.auditorKeyHash(), auditor.keyHash);
    assert.equal(await plimsoll.read.epochCount(), 0n);
  });

  it("keeps a published epoch as the snapshot of its moment when reserves move afterwards", async () => {
    const { plimsoll, twoReserves, setQor, publish } = await setup();
    const { a, b } = await twoReserves();
    await setQor(b.signer, 0n);
    await setQor(a.signer, 500n);
    await publish(1n, 100n, 0n);
    await setQor(a.signer, 0n);
    const e = await plimsoll.read.epochs([1n]);
    assert.deepEqual([e[3], e[9]], [500n, true]);
  });
});
