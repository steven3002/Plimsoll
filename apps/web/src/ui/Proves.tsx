import { Check, Minus } from "lucide-react";

// Both lists follow the README's "How it works" and "Known limits"; change them together.
const PROVES = [
  "Each customer can check, in the browser, that their balance is counted in the published total.",
  "The total is the one the pinned auditor signed with ML-DSA-87, a post-quantum signature the contract checks on chain with QoreChain's pqcVerify.",
  "What the reserve accounts held when the epoch was published, read on chain by the contract itself, compared asset by asset with that total.",
  "Every reserve account proved it belongs to the exchange with its own post-quantum key.",
];
const DOESNT = [
  "That no balance in the tree is negative. Customers checking their own entries, and disputing, are the safeguard.",
  "That the list includes every debt: the exchange still controls the customer list.",
  "That the reserves stayed after the epoch. They are read at one moment; the dashboard's “Right now” check shows any later change.",
  "Reserves on other chains. Only QOR and the fUSD token on QoreChain are counted.",
];

/** "What this proves / what it doesn't", written from the project's known limits. */
export function Proves({ compact = false }: { compact?: boolean }) {
  const list = (items: string[], Icon: typeof Check, cls: string) => (
    <ul className="space-y-2.5">
      {items.map((t) => (
        <li key={t} className="flex gap-2.5 text-[15px] leading-6">
          <Icon size={18} aria-hidden className={`mt-1 shrink-0 ${cls}`} strokeWidth={2.5} />
          <span>{t}</span>
        </li>
      ))}
    </ul>
  );
  const body = (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="rounded-[18px] bg-ok-tint p-5">
        <h3 className="mb-3 text-[17px] font-extrabold">What this proves</h3>
        {list(PROVES, Check, "text-ok")}
      </div>
      <div className="rounded-[18px] bg-soft p-5">
        <h3 className="mb-3 text-[17px] font-extrabold">What it doesn't prove</h3>
        {list(DOESNT, Minus, "text-muted")}
      </div>
    </div>
  );
  if (!compact) return body;
  return (
    <details className="mt-3">
      <summary className="link cursor-pointer list-none">What this proves, and what it doesn't</summary>
      <div className="mt-3">{body}</div>
    </details>
  );
}
