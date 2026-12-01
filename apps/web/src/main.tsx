import "@rainbow-me/rainbowkit/styles.css";
import "@fontsource/plus-jakarta-sans/latin-400.css";
import "@fontsource/plus-jakarta-sans/latin-500.css";
import "@fontsource/plus-jakarta-sans/latin-600.css";
import "@fontsource/plus-jakarta-sans/latin-700.css";
import "@fontsource/plus-jakarta-sans/latin-800.css";
import "@fontsource/jetbrains-mono/latin-400.css";
import "@fontsource/jetbrains-mono/latin-600.css";
import "./ui/theme.css";

import { lightTheme, RainbowKitProvider } from "@rainbow-me/rainbowkit";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import { createRoot } from "react-dom/client";
import { WagmiProvider } from "wagmi";

import { App } from "./app/App.js";
import { ErrorBoundary } from "./app/Problems.js";
import { config } from "./wagmi.js";

const queryClient = new QueryClient();

// The wallet modal keeps RainbowKit's own layout; only its accent, corners and font follow the app.
const theme = lightTheme({ accentColor: "#0D0F10", accentColorForeground: "#FFFFFF", borderRadius: "large", fontStack: "system" });
theme.fonts.body = '"Plus Jakarta Sans", system-ui, sans-serif';

const container = document.getElementById("root");
if (!container) {
  throw new Error("Root element #root not found");
}

createRoot(container).render(
  <React.StrictMode>
    <ErrorBoundary inFrame={false}>
    <WagmiProvider config={config}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider
          theme={theme}
          appInfo={{
            appName: "Plimsoll",
            learnMoreUrl: "https://github.com/steven3002/Plimsoll#readme",
            disclaimer: ({ Text }) => <Text>Plimsoll runs on QoreChain testnet. You need QoreX only to sign as the auditor, a reserve or a customer filing a dispute; reading and checking need no wallet.</Text>,
          }}
        >
          <App />
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
    </ErrorBoundary>
  </React.StrictMode>,
);
