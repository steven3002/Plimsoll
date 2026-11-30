import { BrowserRouter, Route, Routes } from "react-router-dom";

import { Layout } from "./Layout.js";

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<p>Plimsoll: proof of reserves on QoreChain testnet.</p>} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
