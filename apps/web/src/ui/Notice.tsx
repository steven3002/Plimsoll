import type { ReactNode } from "react";

/** A status or refusal message in plain English; `tone` sets its colour. */
export function Notice({ tone = "info", children }: { tone?: "info" | "ok" | "warn" | "error"; children: ReactNode }) {
  return (
    <p className={`notice notice-${tone}`} role={tone === "error" || tone === "warn" ? "alert" : "status"}>
      {children}
    </p>
  );
}
