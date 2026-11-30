import { ConnectButton } from "@rainbow-me/rainbowkit";
import { qorechainTestnet } from "@qorechain/evm";
import { NavLink, Outlet } from "react-router-dom";
import { useAccount } from "wagmi";

import { Notice } from "../ui/Notice.js";

const CSS = `
body { margin: 0; font-family: system-ui, sans-serif; color: #17202a; background: #f6f7f9; }
.page { max-width: 880px; margin: 0 auto; padding: 0 1rem 3rem; }
.top { display: flex; flex-wrap: wrap; gap: .75rem; align-items: center; justify-content: space-between; padding: 1rem 0; }
.top nav { display: flex; flex-wrap: wrap; gap: .75rem; }
.top a { color: #1d4ed8; text-decoration: none; }
.top a.active { font-weight: 600; text-decoration: underline; }
.brand { font-size: 1.3rem; font-weight: 700; }
.demo { background: #fff7d6; border: 1px solid #e6c84f; padding: .5rem .75rem; border-radius: 6px; font-size: .9rem; }
.notice { padding: .6rem .8rem; border-radius: 6px; border: 1px solid #c9d3e0; background: #eef3fb; }
.notice-ok { background: #e7f6ec; border-color: #8fd1a5; }
.notice-warn { background: #fff4e0; border-color: #f0b65a; }
.notice-error { background: #fdecec; border-color: #ea8f8f; }
table { border-collapse: collapse; width: 100%; margin: .5rem 0; background: #fff; }
th, td { text-align: left; padding: .4rem .5rem; border-bottom: 1px solid #e3e7ee; vertical-align: top; }
textarea { width: 100%; box-sizing: border-box; font-family: monospace; font-size: .8rem; }
button { margin: .5rem .5rem .5rem 0; padding: .5rem .9rem; border-radius: 6px; border: 1px solid #1d4ed8; background: #1d4ed8; color: #fff; cursor: pointer; }
button:disabled { opacity: .5; cursor: default; }
.address { display: inline-flex; flex-direction: column; } .address small { color: #5b6573; }
.wrap { word-break: break-all; } .muted { color: #5b6573; font-size: .9rem; }
.plain { list-style: none; padding: 0; } .plain li { margin: .3rem 0; }
.card { background: #fff; border: 1px solid #e3e7ee; border-radius: 8px; padding: .5rem 1rem; margin-top: 1rem; }
.file input { display: block; margin: .5rem 0; }
dt { font-weight: 600; margin-top: .5rem; }
`;

export function Layout() {
  const { chainId, isConnected } = useAccount();
  return (
    <div className="page">
      <style>{CSS}</style>
      <header className="top">
        <NavLink to="/" className="brand" end>Plimsoll</NavLink>
        <nav>
          <NavLink to="/" end>Dashboard</NavLink>
          <NavLink to="/check">Check my balance</NavLink>
          <NavLink to="/auditor">Auditor</NavLink>
          <NavLink to="/reserves">Reserves</NavLink>
        </nav>
        <ConnectButton showBalance={false} chainStatus="icon" />
      </header>
      <p className="demo">Testnet demo: the exchange, its customers and their balances are demo data on QoreChain testnet. No real funds.</p>
      {isConnected && chainId !== qorechainTestnet.id && <Notice tone="warn">Switch your wallet to QoreChain testnet (chain 9800). Plimsoll runs on testnet only.</Notice>}
      <main>
        <Outlet />
      </main>
    </div>
  );
}
