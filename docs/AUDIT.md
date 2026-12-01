# Audit

Plimsoll's contract is audited in two stages with the QCAI Contract Auditor on the QoreChain dashboard (Build → AI Audit), with the same EVM/Solidity setting both times. Both reports are kept in [`docs/audit/`](audit/) as dated PDFs.

## Setting and scope

- **Setting:** Ethereum (EVM/Solidity), the same for both stages. With an EVM setting, QCAI reports quantum readiness as "Not scored". That is expected for Solidity; this file explains the post-quantum design instead.
- **Source reviewed:** `apps/contracts/contracts/solvency/Plimsoll.sol`, with the Bowline files it imports, pasted in import order:
  1. `IQorePQC.sol`
  2. `PQApproval.sol`
  3. `PQText.sol`
  4. `Plimsoll.sol`

  `PQText` uses OpenZeppelin Contracts 5.6.1 `Strings`, unmodified.
- QCAI reviews the pasted source only. The tests below cover runtime behaviour.

## Changes made before Stage 1

An internal security review of the contract and its tools changed the contract before it was sent to QCAI. The first deployment was retired; the audited source is the current one.

| Change | Why |
|---|---|
| Epoch and reserve approvals carry `expiresAt` and are refused after it (`Expired`) | A signed epoch used to stay valid for ever, so the exchange could publish it whenever it suited. |
| The epoch and dispute texts name their signer | A signature can't be replayed on another account that shares the key. |
| `RolesNotSeparate`: the auditor can't be the publisher or the deployer | A stolen bot key must not be the auditor's key. |
| `FusdNotContract`: the fUSD address must have code | A mistyped address used to deploy and then make every publish revert. |

Known and accepted: the auditor key pin can't move after a key rotation (the contract must be redeployed), reserves are read at one moment, and the dispute count can be inflated by anyone with a registered key.

## Stage 1 findings

Stage 1 has not been run yet. Each finding will be listed here with what was done: fixed (with the regression test), or documented as a false positive (with the reason).

| # | Finding | Severity | What was done | Test |
|---|---|---|---|---|

## Stage 2

Stage 2 runs after every Stage 1 finding is handled, with the same setting.

## Post-quantum calls

Plimsoll calls two QoreChain precompiles, always with a low-level `staticcall`, and fails closed:

- a call that reverts → `PrecompileCallFailed(address)`;
- a call that succeeds with empty return data (an inactive precompile) → `PrecompileInactive(address)`.

| Where | Precompile | What it protects | Tests |
|---|---|---|---|
| `constructor` → `_keyStatus(auditor)` (`Plimsoll.sol`, `_keyStatus`) | `pqcKeyStatus` (`0x…0a02`) | Pins `keccak256` of the auditor's ML-DSA-87 key, and only if it is registered, algorithm 1 (ML-DSA-87) and possession-proven. An unproven key could belong to someone who doesn't hold it. The constructor also refuses an auditor that is the publisher or the deployer, so the bot's key can never be the auditor's. | "pins the auditor's possession-proven key hash"; "refuses an auditor key that is unregistered, unproven or not ML-DSA-87"; "refuses deployment when pqcKeyStatus is inactive" |
| `addReserve` → `PQApproval.verify(reserve, …)` | `pqcKeyStatus`, then `pqcVerify` (`0x…0a01`) | The reserve account itself signs `plimsoll-v1\|reserve\|9800\|<contract>\|<reserve>\|<exchangeId>\|<expiresAt>\|<nonce>`, so nobody can claim someone else's wallet as a reserve, and a consent can't be used after it expires. | "adds a reserve on its own approval and lists it"; "refuses a forged approval, a non-admin caller and a second registration"; "refuses a reserve whose key has no proof of possession"; "refuses a reserve when pqcVerify or pqcKeyStatus is inactive" |
| `publishEpoch` → `PQApproval.verify(auditor, …)`, compared with `auditorKeyHash` | `pqcKeyStatus`, then `pqcVerify` | Only the pinned auditor key can approve an epoch's root and liabilities, in `plimsoll-v1\|epoch\|9800\|<contract>\|<auditor>\|<epoch>\|<root>\|<liabilitiesHash>\|<expiresAt>\|<nonce>`. A stolen publisher-bot key, a rotated auditor key or a stale approval can't publish. | "refuses an epoch not signed by the pinned auditor key"; "refuses a replayed nonce and altered totals"; "refuses an epoch when pqcVerify is inactive" |
| `publishEpoch` → `_measure` → `_keyStatus(reserve)` for each reserve | `pqcKeyStatus` | The quantum-protected share: the part of each asset's reserves held by accounts whose key is registered, ML-DSA-87 and possession-proven at publication. | "counts only possession-proven reserve keys in the quantum-protected share" |
| `fileDispute` → `PQApproval.verify(msg.sender, …)` | `pqcKeyStatus`, then `pqcVerify` | A dispute is the customer's own signed statement about their leaf, `plimsoll-v1\|dispute\|9800\|<contract>\|<account>\|<epoch>\|<leafHash>\|<nonce>`, which names the account; one per account per epoch. | "records one signed dispute per account per epoch"; "refuses an unknown epoch, someone else's signature and a reused nonce" |

`PQApproval.verify` (Bowline) checks, in order:

1. the signature length (4,627 bytes);
2. that the text does not start with `qorechain-`;
3. `pqcKeyStatus(signer)`: registered, algorithm 1, possession proven;
4. `pqcVerify(pubkey, signature, "qorechain-msg-v1|qorechain-diana|" + text)`, the bytes QoreX's `signArbitrary` signs.

It returns `keccak256(pubkey)`. Replay protection belongs to Plimsoll: `usedNonce[signer][nonce]`, and every text names the app, the EVM chain id, the contract and the action.

## Tests

- `pnpm --filter contracts test` runs 30 tests on Hardhat's simulated network. Bowline's test doubles are installed at `0x…0a01` and `0x…0a02` with `hardhat_setCode`. Approvals are real ML-DSA-87 signatures, checked in TypeScript before the mock accepts them, so wrong bytes fail as they would on chain.
- Each guard in the contract was removed one at a time (24 cases), and each removal makes at least one test fail.
- `pnpm --filter contracts check:precompiles` calls both precompiles live on testnet with plain `eth_call` (never a state override). It checks that the deployed contract's pinned key hash matches the auditor's current key.
