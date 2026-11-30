import { ConnectButton } from "@rainbow-me/rainbowkit";
import { NavLink, Outlet } from "react-router-dom";

export function Layout() {
  return (
    <div className="page">
      <header className="top">
        <NavLink to="/" className="brand">
          Plimsoll
        </NavLink>
        <ConnectButton showBalance={false} chainStatus="icon" />
      </header>
      <main>
        <Outlet />
      </main>
    </div>
  );
}
