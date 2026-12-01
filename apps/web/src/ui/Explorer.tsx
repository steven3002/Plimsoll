import { ExternalLink } from "lucide-react";
import type { ReactNode } from "react";

// The QoreChain explorer opens mainnet unless asked for testnet; `?network=testnet` is the form its own
// "Open it on Testnet" link uses, for both pages below.
const EXPLORER = "https://explore.qore.network";

export const explorerAddress = (address: string) => `${EXPLORER}/address/${address}?network=testnet`;
export const explorerTx = (hash: string) => `${EXPLORER}/tx/${hash}?network=testnet`;

export const REPO = "https://github.com/steven3002/Plimsoll";

/** A link that leaves the app, marked with an icon and announced as opening in a new tab. */
export function OutLink({ href, children, className = "link" }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={`inline-flex items-center gap-1 ${className}`}>
      {children}
      <ExternalLink size={14} aria-hidden className="shrink-0" />
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

/** A shortened hash or address for a sentence: `0x197A…FbB3`. Full values are shown with AddressFull. */
export function short(value: string, head = 6, tail = 4): string {
  return value.length <= head + tail + 1 ? value : `${value.slice(0, head)}…${value.slice(-tail)}`;
}
