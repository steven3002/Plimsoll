# Plimsoll

**Proof of reserves that a quantum computer can't fake, and that every customer can check.**

> **Status:** in development for the QoreChain *Build Before Q-Day* fest, on QoreChain testnet (`qorechain-diana`, EVM chain id 9800). This README describes the design. Setup steps, contract addresses and the live link are added as each part lands.

## Why

- **Regulators are starting to demand frequent proofs.** Brazil's central bank will require licensed crypto exchanges to prove asset sufficiency every day from 1 January 2027 ([crypto.news](https://crypto.news/brazil-central-bank-orders-daily-crypto-exchange-asset-proof-by-2027/)).
- **A reserve proof means something only if three things hold:** the reserve wallets really belong to the exchange, the liabilities include every customer, and the attestation can't be forged later. Today all three rest on classical signatures or on trust.
- **Quantum makes it worse.** Exchange wallets transact all day, so their public keys are exposed. Attestations signed with classical keys could be forged once those keys fall, and years of solvency records would lose their value.

## What it does

- **Register reserves.** Each reserve account proves it belongs to the exchange by signing with its own ML-DSA-87 key.
- **Pin the auditor.** The auditor's post-quantum key is pinned when the contract is deployed. Only epochs that auditor signs can be published.
- **Publish epochs.** The exchange builds a salted Merkle-sum tree of customer balances. The auditor signs the root and the totals, and a publisher bot submits them. The contract reads the reserves' balances on chain and records the ratio per asset.
- **Let every customer check.** Each customer gets a proof file and checks in the browser that their balance is included, without seeing anyone else's.
- **Dispute.** A customer whose entry is wrong files a signed dispute on chain.
- **Show the quantum-protected share.** The dashboard shows how much of the reserves sits in accounts with a registered, possession-proven post-quantum key, a figure only QoreChain's `pqcKeyStatus` precompile can give.

## How it works

### Post-quantum design

- Reserve registrations, epochs and disputes are texts signed with ML-DSA-87 in QoreX (`qorechain-msg-v1|qorechain-diana|<text>`). The contract checks them with QoreChain's `pqcVerify` precompile, against keys read with `pqcKeyStatus`. Keys without proof of possession are refused, and an unavailable precompile fails closed.
- The publisher bot has its own scoped EVM window that reaches only the Plimsoll contract, and its key can't produce the auditor's signature. A stolen bot key can't publish a fake epoch.
- Every signed text names the app, the chain, the contract and a nonce, so a signature can't be replayed elsewhere.
- **Known limit:** a Merkle-sum tree doesn't prove that no balance is negative. Zero-knowledge proofs are the next step.

### Architecture

| Part | What it is |
|---|---|
| `apps/contracts` | Hardhat 3 project from the `create-qorechain-dapp` hardhat template: the `Plimsoll` contract (reserves, auditor pin, epochs, disputes). |
| `packages/merkle-sum` | One Merkle-sum implementation, shared by the prover and the browser. |
| `apps/prover` | Command line: a balances CSV in; the root, totals and one proof file per customer out. Nothing is uploaded. |
| `apps/publisher` | Command line for the publisher bot: keeps its own scoped window and submits signed epochs. |
| `apps/web` | React app from the `create-qorechain-dapp` viem-wagmi template: reserve registration, auditor console, customer check, disputes and dashboard. |
| `docs/AUDIT.md` | The two-stage QCAI audit: every finding and what was done about it. |

## How it's made

The two QoreChain template outputs sit in their own folders with their structure kept. They were created from `apps/` with `create-qorechain-dapp` 0.14.0:

```bash
npx create-qorechain-dapp@0.14.0 contracts --template hardhat --network testnet --package-manager pnpm --yes --no-install
npx create-qorechain-dapp@0.14.0 web --template viem-wagmi --network testnet --package-manager pnpm --yes --no-install
```

`--no-install` lets the whole pnpm workspace install once from the root with one lockfile:

```bash
pnpm install
pnpm test
pnpm build
```

## Built with

- QoreChain testnet, the QoreX wallet, the `pqcVerify` and `pqcKeyStatus` precompiles, and scoped EVM windows
- `create-qorechain-dapp` (hardhat and viem-wagmi templates)
- Solidity, Hardhat 3, viem, wagmi, RainbowKit, React, TypeScript and pnpm
- Bowline, our open-source helper library for QoreChain post-quantum approvals (repository link to follow)

## Roadmap

- [ ] Contract, tests and testnet deployment
- [ ] Merkle-sum module, prover and publisher bot
- [ ] Auditor console, customer check, disputes and dashboard
- [ ] Two-stage QCAI audit (`docs/AUDIT.md`)
- [ ] Public deployment and demo video

## License

MIT. See [LICENSE](LICENSE).
