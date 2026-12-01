# Plimsoll

**Proof of reserves that a quantum computer can't fake, and that every customer can check.**

> **Status:** built for the QoreChain *Build Before Q-Day* fest and deployed on QoreChain testnet (`qorechain-diana`, EVM chain id 9800). Three epochs have been published on chain by the publisher bot (see [Testnet](#testnet)). The two-stage QCAI audit and the public web deployment are in progress.

## Why

- **Regulators are starting to demand frequent proofs.** Brazil's central bank will require licensed crypto exchanges to prove asset sufficiency every day from 1 January 2027 ([crypto.news](https://crypto.news/brazil-central-bank-orders-daily-crypto-exchange-asset-proof-by-2027/)).
- **A reserve proof means something only if three things hold:** the reserve wallets really belong to the exchange, the liabilities include every customer, and the attestation can't be forged later. Today all three rest on classical signatures or on trust.
- **Quantum makes it worse.** Exchange wallets transact all day, so their public keys are exposed. Attestations signed with classical keys could be forged once those keys fall, and years of solvency records would lose their value.

## What it does

- **Register reserves.** Each reserve account proves it belongs to the exchange by signing with its own ML-DSA-87 key; the exchange admin submits the signature. Nobody can claim someone else's wallet. At most 20 reserves.
- **Pin the auditor.** The auditor's post-quantum key is pinned when the contract is deployed. Only epochs that key signs can be published.
- **Publish epochs.** The exchange builds a salted Merkle-sum tree of customer balances. The auditor signs the root and the totals, and a publisher bot submits them. The contract reads every reserve's QOR and fUSD balance on chain and records the ratio per asset: **SOLVENT** only when every asset is covered, otherwise **SHORTFALL**.
- **Let every customer check.** Each customer gets a proof file and checks in the browser that their balance is included, without seeing anyone else's.
- **Dispute.** A customer whose entry is missing or wrong files a signed dispute on chain; the dashboard counts disputes per epoch.
- **Show the quantum-protected share.** The dashboard shows how much of the reserves sits in accounts with a registered, possession-proven post-quantum key, a figure only QoreChain's `pqcKeyStatus` precompile can give.

## How it works

### Post-quantum design

- Reserve registrations, epochs and disputes are texts signed with ML-DSA-87 in QoreX (`signArbitrary` signs `qorechain-msg-v1|qorechain-diana|<text>`):
  - `plimsoll-v1|reserve|9800|<contract>|<reserve>|<exchangeId>|<nonce>`
  - `plimsoll-v1|epoch|9800|<contract>|<epoch>|<root>|<liabilitiesHash>|<nonce>`, where `liabilitiesHash = keccak256(abi.encode(liabQor, liabFusd))`
  - `plimsoll-v1|dispute|9800|<contract>|<epoch>|<leafHash>|<nonce>`
- The contract checks each one with QoreChain's `pqcVerify` precompile against the signer's key read with `pqcKeyStatus`. Keys without proof of possession are refused, and an inactive precompile fails closed. Nonces are per signer, so a signature can't be replayed.
- The contract also exposes each text as a view function. The web app builds the same text with Bowline and refuses to sign if the two differ.
- The publisher bot has its own scoped EVM window that reaches only the Plimsoll contract, with value for fees only. Its key can't produce the auditor's signature, so a stolen bot key can't publish a fake epoch.
- Where every precompile call sits, what it protects and which tests cover it: [`docs/AUDIT.md`](docs/AUDIT.md).

### The Merkle-sum tree

- **Leaf:** `keccak256(abi.encode("plimsoll-leaf-v1", epoch, accountId, balanceQor, balanceFusd, salt))`, with a random 32-byte salt per customer per epoch.
- **Node:** `keccak256(abi.encode(l.hash, l.sumQor, l.sumFusd, r.hash, r.sumQor, r.sumFusd))`; each node carries the sums of its children. An odd last node at a level is paired with a zero node; a single customer is their own root.
- The root's sums are the liabilities the auditor signs. A customer's proof file holds their balance, salt and path. The browser rebuilds the leaf, walks the path and compares both the root and the totals with the epoch on chain.
- Units: QOR in uqor (1 QOR = 1,000,000 uqor); fUSD in its own 6-decimal units.

### Architecture

| Part | What it is |
|---|---|
| `apps/contracts` | Hardhat 3 project from the `create-qorechain-dapp` hardhat template: `contracts/solvency/Plimsoll.sol` (reserves, auditor pin, epochs, disputes), its tests, the Ignition module and scripts. |
| `packages/merkle-sum` | One Merkle-sum implementation, shared by the prover and the browser, with fixed test vectors. |
| `apps/prover` | Command line: a balances CSV in; `root.json` and one proof file per customer out. Nothing is uploaded. |
| `apps/publisher` | Command line for the publisher bot: keeps its own scoped window and submits auditor-signed epochs. |
| `apps/web` | React app from the `create-qorechain-dapp` viem-wagmi template: dashboard, customer check and disputes, auditor console, reserve registration. |
| `docs/AUDIT.md` | The two-stage QCAI audit and every post-quantum call explained. |

## How it's made

The two QoreChain template outputs sit in their own folders with their structure kept. They were created from `apps/` with `create-qorechain-dapp` 0.14.0:

```bash
npx create-qorechain-dapp@0.14.0 contracts --template hardhat --network testnet --package-manager pnpm --yes --no-install
npx create-qorechain-dapp@0.14.0 web --template viem-wagmi --network testnet --package-manager pnpm --yes --no-install
```

`--no-install` lets the whole pnpm workspace install once from the root with one lockfile. Our own code is in the folders listed above.

## Run it locally

Requirements: Node 22 and pnpm 11.

```bash
pnpm install
pnpm test        # contracts (Hardhat), merkle-sum, prover and web (Vitest)
pnpm build       # contracts and the web app
pnpm dev         # the web app on http://localhost:5173
```

Build an epoch with the prover (the demo file holds 10 synthetic customers):

```bash
pnpm --filter prover start build --csv apps/prover/demo-balances.csv --epoch 1 --contract <Plimsoll address>
```

It writes `epoch-1/root.json` for the auditor and `epoch-1/proofs/<accountId>.json` for each customer. Proof files hold each customer's salt, so send each one only to its customer. The auditor opens `root.json` in the Auditor console, signs in QoreX and saves `approval-epoch-1.json`.

Publish with the bot (its mnemonic goes in `apps/publisher/.env`, see `.env.example`; the account needs a little QOR):

```bash
pnpm --filter publisher start register                       # once: the bot's ML-DSA-87 key
pnpm --filter publisher start publish approval-epoch-1.json  # opens or renews its scoped window, then publishes
pnpm --filter publisher start status
```

Deploy your own copy (testnet). Set `QORE_MNEMONIC` and `PRIVATE_KEY` in `apps/contracts/.env`. The auditor must already have a registered, possession-proven ML-DSA-87 key. Change the default accounts in `ignition/modules/Plimsoll.ts` or pass `--parameters`.

```bash
pnpm --filter contracts window status
pnpm --filter contracts window register   # once
pnpm --filter contracts window open       # an unscoped window: a scoped one refuses contract creation
pnpm --filter contracts run deploy
pnpm --filter contracts check:precompiles # live eth_call to pqcKeyStatus and pqcVerify, no state override
pnpm --filter contracts export:abi        # writes apps/web/src/chain/generated/contracts.ts
```

## Testnet

| What | 0x address | qor1 address |
|---|---|---|
| Plimsoll | `0x36e23f5489b8990344055F4e6C5BcB8DBC66Ac00` | `qor1xm3r74yfhzvsx3q9ta8xck7t3k7xdtqqt4mjds` |
| Exchange admin (deployer) | `0x73F8CC8Cf044B990AACCDDe2d43cB5331DC2f22d` | `qor1w0uver8sgjuep2kvmh3dg094xvwu9u3dc8lhva` |
| Auditor (pinned key) | `0xd22b2CCcbed549Ac949825FF9E23b4F988563AD6` | `qor16g4jen9764y6e9ycyhleuga5lxy9vwkk05v5ja` |
| Publisher bot | `0xa3C0746630Bd2F3DdB5c09B8Ed0f9104e8151438` | `qor150q8ge3sh5hnmk6upxuw6ru3qn5p29pcc9d32s` |
| fUSD (FestUSD, 6 decimals) | `0x97143B771D34ddb9130b807b135Ae675A5a963CA` | |

Deployed in transaction `0x0f023e0616ae2c81f159a91acce3f2e39698909a8f28bb86ece6cc02b9c321fd` (block 11,064,960). The deployment record is in `apps/contracts/ignition/deployments/chain-9800/`. The ABI and address the web app uses are in [`apps/web/src/chain/generated/contracts.ts`](apps/web/src/chain/generated/contracts.ts), written by `apps/contracts/scripts/exportAbi.ts`.

**Demo run on testnet (1 Dec 2026).** Scripted accounts played the reserves, the auditor and a customer, each signing with its own registered ML-DSA-87 key; the customers' balances are demo data.

| Step | Result | Transaction |
|---|---|---|
| Two reserves registered on their own signatures | `ReserveAdded` | `0xd126ba1a…cdba22`, `0xb3394af1…9f1c` |
| Epoch 1, published by the bot inside its scoped window (Plimsoll only) | SOLVENT: QOR 328.61%, fUSD 133.33%, 100% quantum-protected | `0xb25f7d54…35ccc2` |
| The bot's window, asked to send to another contract | refused by the chain | — |
| A fake epoch signed with the bot's own key | refused (`BadSignature`) | — |
| Epoch 2; a customer's proof file checked against the root; a signed dispute | included; dispute recorded; a second dispute refused (`AlreadyDisputed`) | `0x7a140251…6d3b2`, `0xa2108683…0f22` |
| Funds moved out of a reserve; epoch 3 | SHORTFALL in QOR (91.51%); fUSD still covered | `0x9ee9f252…af0d` |

Measured gas: `publishEpoch` with 2 reserves 538,492 (`eth_estimateGas`), plus about 14,600 per extra reserve. 20 reserves come to roughly 800,000.

## Tests

- `apps/contracts`: 23 Hardhat tests, with Bowline's precompile test doubles and real ML-DSA-87 signatures.
  - Covers forged and replayed approvals, the wrong auditor and a rotated auditor key, skipped epochs and publisher-only publishing.
  - Covers a shortfall per asset, ratios with zero liabilities, the quantum-protected share with mixed keys, dispute rules and the 20-reserve cap.
  - Checks the shared text vectors, and that every check fails closed when a precompile is inactive.
- `packages/merkle-sum`: 11 tests on fixed vectors for 1, 2, 3 and 5 customers, plus tampered and malformed proofs.
- `apps/prover`: 7 tests; negative, fractional and malformed balances are refused.
- `apps/web`: 29 Vitest tests: the signed texts against the vectors shared with the contract tests, the Merkle-sum vectors in the web build, the epoch figures and every refusal message.

## Audit

The contract goes through QCAI's two-stage audit with the same EVM/Solidity setting; findings, fixes and every `pqcVerify` and `pqcKeyStatus` call are in [`docs/AUDIT.md`](docs/AUDIT.md), and both reports go in [`docs/audit/`](docs/audit/).

## Known limits

- **A Merkle-sum tree doesn't prove that no balance is negative.** The prover refuses negative balances, but a dishonest exchange could still build a tree with one, to hide liabilities. Customers checking their own entries and filing disputes are the check on that. A zero-knowledge proof of non-negative balances is the next step.
- **The exchange still controls the liabilities list.** Customers checking their entries and public disputes are the check on that, too.
- **Reserves are read on QoreChain only:** QOR balances and the fUSD ERC-20 balance (bank-coin fUSD doesn't count).
- **At most 20 reserve accounts**, to bound the gas of `publishEpoch`.
- **A rotated auditor key stops publishing** until the contract is redeployed; re-pinning isn't built.
- **Testnet only.** QoreChain's PQC precompiles are active on testnet.

## Credits

- [`create-qorechain-dapp`](https://www.npmjs.com/package/create-qorechain-dapp) 0.14.0 (hardhat and viem-wagmi templates), `@qorechain/sdk`, `@qorechain/evm` and `@qorechain/qorex-rainbowkit` by QoreChain.
- Bowline, our open-source post-quantum approval library for QoreChain (`PQApproval`, `PQText`, `approvalText`, `signText`, `keyStatus` and its Hardhat test doubles), used by name as a dependency; repository link to follow with its public tag.
- OpenZeppelin Contracts (`Strings`, through Bowline), Hardhat 3, viem, wagmi, RainbowKit, React, React Router, Vite, Vitest, tsx, TypeScript and pnpm.

## License

MIT. See [LICENSE](LICENSE).
