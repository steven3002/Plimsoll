# How AI was used

## Workflow

- **Planning (people, with AI drafting):** the team wrote the product description, the flow (data objects, signed texts, refusals) and a fixed file map before any code. AI drafted the documents; the owner approved the architecture and every change to the spec.
- **Facts before code:** each fact the code relies on (precompile interfaces, QoreX's signing format, window limits, package versions) was checked by running it, or by reading the source at a pinned commit or a saved page. Facts that couldn't be checked were kept as open questions, not assumed.
- **Building (AI, unattended, one scope at a time):** an AI coding agent (Claude) worked through six scopes: facts, scaffold, contract, prover and bot, web app, and shipping. Each piece of work went into its own branch and pull request for the owner to merge.
- **Security review (1 Dec):** after the build, the agent reviewed the code as an attacker would and reproduced each suspected hole with a failing test or a script run before calling it real. It then fixed each with a regression test, removed each guard on purpose to see its test fail, and redeployed the contract. The owner asked for the review and approved the changes to the flow.
- **The interface (1 Dec):** the owner recreated a reference design from Dribbble images with an AI tool, as a mood board for the look only. An AI coding session then built the web interface from the project's own UI research (what each page must show, the two key visuals, the states and the wording) in that style. It wrote its own components, computed every colour pair's contrast with a script, and screenshotted each page at desktop and phone width.
- **Evidence:** every test run, every deliberate break of a guard (each must make a test fail) and every testnet transaction was logged with its command and date.

## What was generated

- The Solidity contract `Plimsoll.sol`, its Hardhat tests (including the fail-closed tests) and the Ignition module.
- The deploy helper scripts `checkPrecompiles.ts` and `exportAbi.ts`.
- The `merkle-sum` package and its vectors. The vectors come from a separate reference script, so the module isn't tested against itself.
- The prover and the publisher bot.
- The web app's pages, the refusal messages and the Vitest tests.
- The README, `docs/AUDIT.md` and this file.

## What people did

- Chose the problem and the product, and approved the architecture, the scope and the design decisions.
- Hold every key: the testnet accounts' funding, QoreX sittings, the faucet, and the QCAI audit runs, which need a signed-in owner.
- Review and merge every pull request, deploy the web app, and record the demo video.
- Own Bowline, the shared post-quantum approval library Plimsoll uses. It is developed and released from its own repository.
