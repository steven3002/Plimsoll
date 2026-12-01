import { ConnectButton } from "@rainbow-me/rainbowkit";
import { AlertTriangle, Wallet } from "lucide-react";

/** RainbowKit's own Connect button, drawn as a pill through its documented custom renderer; the modals stay RainbowKit's. */
export function WalletButton({ full = false }: { full?: boolean }) {
  return (
    <ConnectButton.Custom>
      {({ account, chain, mounted, openAccountModal, openChainModal, openConnectModal }) => {
        const width = full ? "w-full" : "";
        if (!mounted) return <span aria-hidden className={`btn-dark invisible ${width}`}>Connect</span>;
        if (!account || !chain) {
          return (
            <button type="button" onClick={openConnectModal} className={`btn-dark min-h-[44px] px-5 ${width}`}>
              <Wallet size={18} aria-hidden /> Connect QoreX
            </button>
          );
        }
        if (chain.unsupported) {
          return (
            <button type="button" onClick={openChainModal} className={`btn min-h-[44px] border-warn bg-warn-tint px-5 text-warn ${width}`}>
              <AlertTriangle size={18} aria-hidden /> Wrong network
            </button>
          );
        }
        return (
          <button type="button" onClick={openAccountModal} className={`btn-quiet min-h-[44px] px-5 ${width}`} aria-label={`Connected account ${account.address}. Open account menu`}>
            <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-ok" />
            <span className="mono text-sm">{account.displayName}</span>
          </button>
        );
      }}
    </ConnectButton.Custom>
  );
}
