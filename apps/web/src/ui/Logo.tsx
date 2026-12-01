/** The load-line mark (a ring crossed by a bar), drawn for Plimsoll. Decorative unless `title` is given. */
export function Mark({ size = 28, title }: { size?: number; title?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" role={title ? "img" : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <circle cx="16" cy="16" r="11" fill="none" stroke="currentColor" strokeWidth="3" />
      <rect x="1" y="14.25" width="30" height="3.5" rx="1" fill="currentColor" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="inline-flex items-center gap-2 text-[22px] font-extrabold tracking-tightish">
      <Mark size={26} />
      Plimsoll
    </span>
  );
}
