import { ChevronDown, FlaskConical, Menu, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useAccount } from "wagmi";

import { plimsollAddress } from "../chain/generated/contracts.js";
import { explorerAddress, OutLink, REPO } from "../ui/Explorer.js";
import { Wordmark } from "../ui/Logo.js";
import { Notice } from "../ui/Notice.js";
import { PAGE_NOTICE_TEXT, pageNotice } from "../ui/pageNotice.js";
import { useOnline } from "../ui/useOnline.js";
import { ErrorBoundary } from "./Problems.js";
import { WalletButton } from "./WalletButton.js";

export const DEMO_SENTENCE = "Testnet demo: the exchange, its customers and their balances are demo data on QoreChain testnet. No real funds.";

const MAIN = [
  { to: "/dashboard", label: "Dashboard" },
  { to: "/check", label: "Check my balance" },
  { to: "/#how-it-works", label: "How it works" },
];
const OPERATORS = [
  { to: "/auditor", label: "Auditor console", note: "Sign each epoch's totals" },
  { to: "/reserves", label: "Reserve accounts", note: "List and add reserves" },
  { to: "/reserves/sign", label: "Sign as a reserve", note: "Prove an account is the exchange's" },
];

const pill = ({ isActive }: { isActive: boolean }) =>
  `rounded-full px-3.5 py-2 text-sm font-semibold transition-colors ${isActive ? "bg-lime text-ink" : "text-white hover:text-lime"}`;

export function DemoChip() {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-demo-tint px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.06em] text-demo sm:px-3 sm:text-[12px]" title={DEMO_SENTENCE}>
      <FlaskConical size={14} aria-hidden /> Testnet demo
    </span>
  );
}

function OperatorsMenu() {
  const ref = useRef<HTMLDetailsElement>(null);
  const { pathname } = useLocation();
  useEffect(() => ref.current?.removeAttribute("open"), [pathname]);
  return (
    <details ref={ref} className="group relative">
      <summary className="flex cursor-pointer list-none items-center gap-1 rounded-full px-3.5 py-2 text-sm font-semibold text-white hover:text-lime [&::-webkit-details-marker]:hidden">
        For operators <ChevronDown size={16} aria-hidden className="transition-transform group-open:rotate-180" />
      </summary>
      <div className="absolute right-0 top-full z-40 mt-3 w-72 rounded-[18px] border-1.5 border-ink bg-white p-2 text-ink shadow-press">
        {OPERATORS.map((o) => (
          <NavLink key={o.to} to={o.to} end className={({ isActive }) => `block rounded-[12px] px-3 py-2.5 hover:bg-soft ${isActive ? "bg-soft" : ""}`}>
            <span className="block font-semibold">{o.label}</span>
            <span className="block text-sm text-muted">{o.note}</span>
          </NavLink>
        ))}
        <p className="px-3 pb-1 pt-2 text-[13px] text-muted">These pages sign with QoreX.</p>
      </div>
    </details>
  );
}

function MobileMenu({ onClose }: { onClose: () => void }) {
  return (
    <div id="mobile-menu" className="on-ink mx-3 mb-3 rounded-[18px] bg-ink p-3 text-white lg:hidden">
      <nav aria-label="Main" className="flex flex-col">
        {[...MAIN, ...OPERATORS].map((l) => (
          <NavLink key={l.to} to={l.to} end onClick={onClose} className={({ isActive }) => `flex min-h-[44px] items-center rounded-[12px] px-3 font-semibold ${isActive && !l.to.includes("#") ? "bg-lime text-ink" : "hover:bg-ink-2"}`}>
            {l.label}
          </NavLink>
        ))}
      </nav>
      <div className="mt-3"><WalletButton full /></div>
    </div>
  );
}

function Header() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  return (
    <header>
      <div className="flex min-h-[64px] items-center justify-between gap-3 px-4 pt-3 sm:px-8 sm:pt-5">
        <Link to="/" aria-label="Plimsoll, home" className="rounded-full text-ink"><Wordmark /></Link>
        <div className="hidden items-center gap-2.5 lg:flex">
          <nav aria-label="Main" className="on-ink flex items-center gap-1 rounded-full bg-ink px-2 py-1.5">
            {MAIN.map((l) => (
              <NavLink key={l.to} to={l.to} end className={l.to.includes("#") ? () => pill({ isActive: false }) : pill}>{l.label}</NavLink>
            ))}
            <OperatorsMenu />
          </nav>
        </div>
        <div className="flex items-center gap-2">
          <DemoChip />
          <span className="hidden lg:inline-flex"><WalletButton /></span>
          <button type="button" className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-ink text-white lg:hidden" aria-expanded={open} aria-controls="mobile-menu" onClick={() => setOpen((o) => !o)}>
            {open ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}
            <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
          </button>
        </div>
      </div>
      {open && <MobileMenu onClose={() => setOpen(false)} />}
    </header>
  );
}

function Footer() {
  return (
    <footer className="on-ink wrap-page py-10 text-[15px] text-ink-soft sm:py-14">
      <div className="grid gap-8 md:grid-cols-[1.3fr_1fr_1fr]">
        <div>
          <p className="text-[22px] font-extrabold tracking-tightish text-white">Check it yourself.</p>
          <p className="mt-2 max-w-md">Everything on these pages can be checked on QoreChain testnet, and the whole system can be run from the README.</p>
          <p className="mt-4"><OutLink href={`${REPO}#run-it-locally`} className="font-semibold text-lime underline underline-offset-4">Run it yourself in 5 minutes</OutLink></p>
        </div>
        <ul className="space-y-2">
          <li><OutLink href={`${REPO}#readme`} className="text-white hover:text-lime">README</OutLink></li>
          <li><OutLink href={REPO} className="text-white hover:text-lime">Source on GitHub</OutLink></li>
          <li><OutLink href={`${REPO}/blob/main/docs/AUDIT.md`} className="text-white hover:text-lime">Audit notes</OutLink></li>
          {plimsollAddress && <li><OutLink href={explorerAddress(plimsollAddress)} className="text-white hover:text-lime">Contract on the explorer</OutLink></li>}
        </ul>
        <div className="space-y-3">
          <p className="flex items-start gap-2"><FlaskConical size={18} aria-hidden className="mt-0.5 shrink-0 text-lime" /><span>{DEMO_SENTENCE}</span></p>
          <p>Plimsoll runs on QoreChain testnet only (chain 9800).</p>
        </div>
      </div>
    </footer>
  );
}

export function Layout() {
  const { chainId, isConnected } = useAccount();
  const online = useOnline();
  const { pathname } = useLocation();
  const notice = pageNotice({ online, connected: isConnected, chainId, deployed: Boolean(plimsollAddress) });
  return (
    <div className="min-h-screen bg-ink p-2 sm:p-4 lg:p-6">
      <a href="#main" className="sr-only z-50 rounded-full bg-lime px-4 py-2 font-semibold text-ink focus:not-sr-only focus:absolute focus:left-4 focus:top-4">Skip to content</a>
      <div className="window">
        <Header />
        {notice && (
          <div className="wrap-page" aria-live="polite">
            <Notice tone={notice === "not-deployed" ? "info" : "warn"}>{PAGE_NOTICE_TEXT[notice]}</Notice>
          </div>
        )}
        <main id="main" tabIndex={-1} className="pb-12 pt-4 outline-none sm:pb-16">
          <ErrorBoundary resetKey={pathname}><Outlet /></ErrorBoundary>
        </main>
      </div>
      <Footer />
    </div>
  );
}
