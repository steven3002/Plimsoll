import { ArrowDown, ArrowRight, Bot, FileCheck, KeyRound, Landmark } from "lucide-react";

import { explorerAddress, OutLink, short } from "../../ui/Explorer.js";

interface Links {
  reserves?: number;
  auditor?: string;
  pinnedKeyHash?: string;
  publisher?: string;
  contract?: string;
}

/** The subject of the reserves step: "Each of the 2 reserve accounts", or "Each reserve account" before the count is known. */
function reserveAccounts(count?: number): string {
  if (count === undefined || count === 0) return "Each reserve account";
  return count === 1 ? "The reserve account" : `Each of the ${count} reserve accounts`;
}

/** Visual D: who signs what, in order. The contract, not the bot, does the checking. */
export function SignatureChain({ reserves, auditor, pinnedKeyHash, publisher, contract }: Links) {
  const steps = [
    {
      Icon: KeyRound, n: 1, title: "Reserves",
      body: `${reserveAccounts(reserves)} proved it belongs to the exchange, signing with its own ML-DSA-87 key.`,
      check: "pqcVerify + pqcKeyStatus",
    },
    {
      Icon: FileCheck, n: 2, title: "Auditor",
      body: "Signs each epoch's customer totals and Merkle root. Its key was pinned when the contract was deployed.",
      check: "ML-DSA-87", address: auditor, extra: pinnedKeyHash ? `key hash ${short(pinnedKeyHash, 8, 6)}` : undefined,
    },
    {
      Icon: Bot, n: 3, title: "Publisher bot",
      body: "Submits the epochs the auditor signed; the contract refuses anything else. Its scoped window reaches only the Plimsoll contract.",
      check: "scoped EVM window", address: publisher,
    },
    {
      Icon: Landmark, n: 4, title: "Plimsoll contract",
      body: "Checks the auditor's signature, reads every reserve's balance on chain, and stores SOLVENT or SHORTFALL.",
      check: "pqcVerify · pqcKeyStatus", address: contract,
    },
  ];
  return (
    <ol className="grid gap-3 lg:grid-cols-4 lg:gap-4">
      {steps.map((s, i) => (
        <li key={s.n} className="relative">
          <div className="h-full rounded-[20px] border-1.5 border-ink bg-white p-4">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-lime text-ink"><s.Icon size={17} aria-hidden /></span>
              <span className="text-[13px] font-bold text-muted">{s.n}</span>
              <h3 className="text-[17px] font-extrabold">{s.title}</h3>
            </div>
            <p className="mt-2 text-[14px] leading-6">{s.body}</p>
            <p className="mono mt-2 text-[12px] text-muted">{s.check}</p>
            {s.address && <p className="mt-1 text-[13px]"><OutLink href={explorerAddress(s.address)}><span className="mono">{short(s.address)}</span></OutLink></p>}
            {s.extra && <p className="mono text-[12px] text-muted">{s.extra}</p>}
          </div>
          {i < steps.length - 1 && (
            <span aria-hidden className="absolute z-10 flex items-center justify-center text-ink max-lg:-bottom-3 max-lg:left-8 lg:-right-[14px] lg:top-1/2 lg:-translate-y-1/2">
              <span className="rounded-full bg-white p-0.5 lg:hidden"><ArrowDown size={16} /></span>
              <span className="hidden rounded-full bg-white p-0.5 lg:inline"><ArrowRight size={16} /></span>
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}
