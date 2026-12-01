import { AlertTriangle, Clock, ShieldAlert, ShieldCheck } from "lucide-react";

/**
 * The four states, each with one fixed colour, an icon shape and words, never colour alone:
 * good (solvent, verified), checking, attention (needs a look), bad (shortfall, not valid).
 */
const KINDS = {
  good: { cls: "border-ok bg-ok-tint text-ok", Icon: ShieldCheck },
  checking: { cls: "border-check bg-check-tint text-check", Icon: Clock },
  attention: { cls: "border-warn bg-warn-tint text-warn", Icon: AlertTriangle },
  bad: { cls: "border-bad bg-bad-tint text-bad", Icon: ShieldAlert },
} as const;

export type StatusKind = keyof typeof KINDS;

export function Status({ kind, children, size = "md" }: { kind: StatusKind; children: React.ReactNode; size?: "md" | "lg" }) {
  const { cls, Icon } = KINDS[kind];
  const big = size === "lg";
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border-1.5 font-extrabold uppercase tracking-[0.04em] ${cls} ${big ? "px-3.5 py-1.5 text-[15px]" : "px-2.5 py-0.5 text-[12px]"}`}>
      <Icon size={big ? 18 : 14} aria-hidden strokeWidth={2.25} />
      {children}
    </span>
  );
}
