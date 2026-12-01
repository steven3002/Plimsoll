import { AlertTriangle, CircleAlert, CircleCheck, Info } from "lucide-react";
import type { ReactNode } from "react";

const TONES = {
  info: { box: "border-check/40 bg-check-tint text-ink", icon: Info, iconClass: "text-check", word: "Note" },
  ok: { box: "border-ok/50 bg-ok-tint text-ink", icon: CircleCheck, iconClass: "text-ok", word: "Done" },
  warn: { box: "border-warn/60 bg-warn-tint text-ink", icon: AlertTriangle, iconClass: "text-warn", word: "Needs attention" },
  error: { box: "border-bad/50 bg-bad-tint text-ink", icon: CircleAlert, iconClass: "text-bad", word: "Problem" },
} as const;

/** A status or refusal message in plain English; `tone` sets its colour, icon and a word for screen readers. */
export function Notice({ tone = "info", children, action }: { tone?: keyof typeof TONES; children: ReactNode; action?: ReactNode }) {
  const t = TONES[tone];
  const Icon = t.icon;
  return (
    <div className={`my-3 flex items-start gap-3 rounded-[16px] border-1.5 px-4 py-3 text-[15px] leading-6 ${t.box}`} role={tone === "error" || tone === "warn" ? "alert" : "status"}>
      <Icon size={20} aria-hidden className={`mt-0.5 shrink-0 ${t.iconClass}`} />
      <div className="min-w-0 flex-1">
        <span className="sr-only">{t.word}: </span>
        <p className="break-words">{children}</p>
        {action && <div className="mt-2">{action}</div>}
      </div>
    </div>
  );
}
