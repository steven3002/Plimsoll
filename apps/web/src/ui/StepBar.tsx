import { Check } from "lucide-react";

/** Numbered steps; done steps get a tick, the current one is marked for screen readers too. */
export function StepBar({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="flex flex-wrap gap-2">
      {steps.map((s, i) => {
        const n = i + 1;
        const done = n < current;
        const now = n === current;
        return (
          <li key={s} aria-current={now ? "step" : undefined}
            className={`inline-flex items-center gap-2 rounded-full border-1.5 px-3 py-1.5 text-[14px] font-semibold ${now ? "border-ink bg-lime text-ink" : done ? "border-ok text-ok" : "border-line text-muted"}`}>
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white text-[12px]">{done ? <Check size={14} aria-hidden strokeWidth={3} /> : n}</span>
            {s}
            {done && <span className="sr-only"> (done)</span>}
          </li>
        );
      })}
    </ol>
  );
}
