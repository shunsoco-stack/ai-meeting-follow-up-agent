export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <span className={compact ? "brand-mark brand-mark--compact" : "brand-mark"} aria-hidden="true">
      <svg viewBox="0 0 48 48" focusable="false">
        <circle cx="10" cy="10" r="3" />
        <circle cx="37" cy="8" r="2.5" />
        <circle cx="40" cy="29" r="3" />
        <path className="brand-mark__links" d="m13 11 7 5m14-6-6 7m9 11-7-1" />
        <rect className="brand-mark__card" x="11" y="14" width="27" height="29" rx="7" />
        <rect className="brand-mark__clip" x="16" y="11" width="17" height="7" rx="3.5" />
        <path className="brand-mark__check" d="m17 26 2 2 4-5m-6 11 2 2 4-5" />
        <path className="brand-mark__lines" d="M26 26h7m-7 8h7" />
      </svg>
    </span>
  );
}
