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

**Report:** [`audit/stage1-2026-12-02.pdf`](audit/stage1-2026-12-02.pdf), QCAI Contract Auditor, setting Ethereum (EVM/Solidity), generated on 2 Dec 2026 at 00:32 in the reviewer's time zone (UTC+1), which is 1 Dec at 23:32 UTC. It gave a score of 78/100, a risk level of “High”, quantum readiness “not scored for this setting”, and 5 findings.

QCAI reviews the pasted text only, and its line numbers are approximate, so each finding was checked against the code and the tests. All five describe protections the contract already has. They are documented as false positives below, each with the code that handles it and the tests that prove it. One regression test was added (marked “added”). The contract did not change, so the deployed contract is the one audited.

| # | Finding | Severity | What was done | Tests |
|---|---|---|---|---|
| 1 | Missing access control on critical functions: validate the reserve address before adding it | High | False positive. `addReserve` is admin-only (`NotAdmin`). The reserve must also approve its own registration: `PQApproval.verify` requires a registered, ML-DSA-87, possession-proven key and checks the reserve's signature with `pqcVerify`. The consent expires (`Expired`), its nonce is single-use (`NonceUsed`), a reserve can't be added twice (`AlreadyReserve`), and at most 20 are tracked (`TooManyReserves`). An address with no registered key, such as the zero address or a contract, can't sign, so it is refused (`KeyNotRegistered`). | “refuses a forged approval, a non-admin caller and a second registration”; “refuses a reserve whose key has no proof of possession”; “refuses the zero address as a reserve: it has no registered key” (added); “refuses a reserve consent after its expiry”; “tracks at most 20 reserves”; “refuses a reserve when pqcVerify or pqcKeyStatus is inactive” |
| 2 | Potential overflow in the ratio calculation; handle zero liabilities | High | False positive. `_ratio` returns 10,000 basis points (100%) when liabilities are zero, so it never divides by zero. Solidity 0.8's checked arithmetic reverts instead of wrapping, and an overflow would need a balance above about 1.1 × 10^73 units. The fUSD token is fixed at deployment. | “reports a 100% ratio when liabilities are zero”; “publishes a solvent epoch with reserves read on chain”; “marks a shortfall per asset” |
| 3 | Unchecked precompile return data | Medium | False positive. Every `pqcKeyStatus` call checks that the call succeeded (`PrecompileCallFailed`), refuses empty return data from an inactive precompile (`PrecompileInactive`) and decodes with `abi.decode`, which reverts on malformed data. The decoded status is then checked: registered, ML-DSA-87 and possession-proven. The auditor's key hash is pinned at deployment. `PQApproval.verify` applies the same checks before and after `pqcVerify`. | “refuses deployment when pqcKeyStatus is inactive”; “refuses a reserve when pqcVerify or pqcKeyStatus is inactive”; “refuses an epoch when pqcVerify is inactive”; “refuses an auditor key that is unregistered, unproven or not ML-DSA-87”; “stops accepting the old auditor key after a rotation, and the pin stays on the original key” |
| 4 | Nonce reuse: add expiry or a larger nonce space | Medium | False positive. Nonces are single-use per signer over the full 256-bit space (`usedNonce[signer][nonce]`, `NonceUsed`). Reserve and epoch approvals also carry `expiresAt` and are refused after it. A dispute can only be filed by its own signer (`verify(msg.sender, …)`), names that account in the signed text, and is limited to one per account per epoch. Every text names the app, the chain, the contract and the action, so it can't be replayed elsewhere. | “refuses a replayed nonce and altered totals”; “refuses an unknown epoch, someone else's signature and a reused nonce”; “records one signed dispute per account per epoch”; “refuses an auditor approval after its expiry and accepts it up to the last second”; “binds the signer: a dispute signed for one account is refused on another that shares the key” |
| 5 | Unbounded loop in `_measure` | Low | False positive. The loop runs over the reserves, which `addReserve` caps at `MAX_RESERVES` = 20 (`TooManyReserves`). A publication therefore makes at most 20 balance reads, 20 fUSD `balanceOf` calls and 20 `pqcKeyStatus` calls. | “tracks at most 20 reserves” |

## Stage 2

Stage 2 runs on the same, unchanged source with the same setting, now that every Stage 1 finding above has been worked through. Its report will be added to [`docs/audit/`](audit/) with its date.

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

- `pnpm --filter contracts test` runs 31 tests on Hardhat's simulated network. Bowline's test doubles are installed at `0x…0a01` and `0x…0a02` with `hardhat_setCode`. Approvals are real ML-DSA-87 signatures, checked in TypeScript before the mock accepts them, so wrong bytes fail as they would on chain.
- Each guard in the contract was removed one at a time (24 cases), and each removal makes at least one test fail.
- `pnpm --filter contracts check:precompiles` calls both precompiles live on testnet with plain `eth_call` (never a state override). It checks that the deployed contract's pinned key hash matches the auditor's current key.
