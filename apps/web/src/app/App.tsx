import { BrowserRouter, Route, Routes } from "react-router-dom";

import { plimsollAddress } from "../chain/generated/contracts.js";
import { AuditorConsole } from "../features/auditor/AuditorConsole.js";
import { CheckPage } from "../features/check/CheckPage.js";
import { Dashboard } from "../features/dashboard/Dashboard.js";
import { RegisterReserve } from "../features/reserves/RegisterReserve.js";
import { Notice } from "../ui/Notice.js";
import { Layout } from "./Layout.js";

function Deployed({ page: Page }: { page: (props: { contract: `0x${string}` }) => React.ReactNode }) {
  return (
    <div className="wrap-page legacy">
      {plimsollAddress ? <Page contract={plimsollAddress} /> : <Notice tone="info">Plimsoll isn't deployed on QoreChain testnet yet.</Notice>}
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Deployed page={Dashboard} />} />
          <Route path="check" element={<Deployed page={CheckPage} />} />
          <Route path="auditor" element={<Deployed page={AuditorConsole} />} />
          <Route path="reserves" element={<Deployed page={RegisterReserve} />} />
          <Route path="*" element={<div className="wrap-page"><Notice tone="info">This page doesn't exist.</Notice></div>} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
