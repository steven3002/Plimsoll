import { Upload } from "lucide-react";
import { useState } from "react";

/** A labelled drop area around the native file input, so it works by keyboard, by tap and by dragging a file onto it. */
export function DropZone({ onFile, label = "Open proof file", hint }: { onFile: (f: File | undefined) => void; label?: string; hint: string }) {
  const [over, setOver] = useState(false);
  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); onFile(e.dataTransfer.files?.[0]); }}
      className={`rounded-[22px] border-1.5 border-dashed p-6 text-center transition-colors sm:p-10 ${over ? "border-ink bg-lime/40" : "border-ink bg-soft"}`}
    >
      <Upload size={28} aria-hidden className="mx-auto" />
      <p className="mt-3 text-[15px] text-muted">Drop the file here, or</p>
      <label className="btn-primary mt-3 cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-link">
        {label}
        <input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
      <p className="mt-3 text-[13px] text-muted">{hint}</p>
    </div>
  );
}
