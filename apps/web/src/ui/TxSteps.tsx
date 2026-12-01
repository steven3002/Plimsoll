import { Check, Clock } from "lucide-react";

export type TxStep = "review" | "checking" | "signing" | "sending" | "waiting" | "done";

const STEPS: { key: Exclude<TxStep, "review">; text: string }[] = [
  { key: "checking", text: "Checking…" },
  { key: "signing", text: "Waiting for your signature in QoreX…" },
  { key: "sending", text: "Sending…" },
  { key: "waiting", text: "Waiting for the transaction…" },
  { key: "done", text: "Recorded" },
];

/** The named states of a signed write, so every wait says what it is waiting for. */
export function TxSteps({ step, signOnly = false }: { step: TxStep; signOnly?: boolean }) {
  const steps = signOnly ? [STEPS[0], STEPS[1], { key: "done" as const, text: "Signed" }] : STEPS;
  const at = steps.findIndex((s) => s.key === step);
  return (
    <ol className="mt-4 space-y-1.5" aria-live="polite">
      {steps.map((s, i) => (
        <li key={s.key} className={`flex items-center gap-2 text-[14px] ${i < at || step === "done" ? "text-ok" : i === at ? "font-bold text-ink" : "text-muted"}`}>
          {i < at || step === "done" ? <Check size={16} aria-hidden strokeWidth={3} /> : <Clock size={16} aria-hidden />}
          {s.text}
        </li>
      ))}
    </ol>
  );
}
