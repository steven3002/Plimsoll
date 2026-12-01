/** The single notice the page frame shows under the header, most important first; null when none applies. */
export type PageNotice = "offline" | "wrong-network" | "not-deployed";

export const PAGE_NOTICE_TEXT: Record<PageNotice, string> = {
  offline: "You're offline. Nothing on this page can be checked until your connection is back.",
  "wrong-network": "Switch your wallet to QoreChain testnet (chain 9800). Plimsoll runs on testnet only.",
  "not-deployed": "Plimsoll isn't deployed on QoreChain testnet yet.",
};

export function pageNotice(s: { online: boolean; connected: boolean; chainId: number | undefined; deployed: boolean }): PageNotice | null {
  if (!s.online) return "offline";
  if (s.connected && s.chainId !== 9800) return "wrong-network";
  if (!s.deployed) return "not-deployed";
  return null;
}
