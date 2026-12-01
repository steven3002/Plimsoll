import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";

import { plimsollAddress } from "../chain/generated/contracts.js";
import { AuditorConsole } from "../features/auditor/AuditorConsole.js";
import { CheckPage } from "../features/check/CheckPage.js";
import { Dashboard } from "../features/dashboard/Dashboard.js";
import { VerdictExample } from "../features/dashboard/Verdict.js";
import { Landing } from "../features/landing/Landing.js";
import { RegisterReserve } from "../features/reserves/RegisterReserve.js";
import { SignReserve } from "../features/reserves/SignReserve.js";
import { Layout } from "./Layout.js";
import { NotFound } from "./Problems.js";

// A development-only page showing every state; `import.meta.env.DEV` is false in a production build, so it is left out.
const DevStates = import.meta.env.DEV ? lazy(() => import("../dev/DevStates.js")) : null;

/** Pages that read the contract; before deployment they say so and show what will appear. */
function Deployed({ page: Page }: { page: (props: { contract: `0x${string}` }) => React.ReactNode }) {
  if (!plimsollAddress) return <div className="wrap-page max-w-[640px]"><VerdictExample /></div>;
  return <Page contract={plimsollAddress} />;
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Landing />} />
          <Route path="dashboard" element={<Deployed page={Dashboard} />} />
          <Route path="epochs/:epoch" element={<Deployed page={Dashboard} />} />
          <Route path="check" element={<Deployed page={CheckPage} />} />
          <Route path="auditor" element={<Deployed page={AuditorConsole} />} />
          <Route path="reserves" element={<Deployed page={RegisterReserve} />} />
          <Route path="reserves/sign" element={<Deployed page={SignReserve} />} />
          {DevStates && <Route path="dev/states" element={<Suspense fallback={null}><DevStates /></Suspense>} />}
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
