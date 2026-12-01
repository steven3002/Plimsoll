import { FileText } from "lucide-react";

/** The exact text to be signed, in readable parts, on the one dark panel of the page. */
export function SignedText({ parts, note }: { parts: [string, string][]; note: string }) {
  return (
    <div className="mt-4 rounded-[18px] bg-ink p-4 text-white">
      <p className="flex items-center gap-2 text-[13px] font-bold uppercase tracking-[0.08em] text-lime"><FileText size={16} aria-hidden /> What you sign</p>
      <dl className="mt-3 grid grid-cols-[7.5rem_1fr] gap-x-3 gap-y-1.5 text-[13px]">
        {parts.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-ink-soft">{k}</dt>
            <dd className="mono min-w-0 break-all">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-[13px] text-ink-soft">{note}</p>
    </div>
  );
}
