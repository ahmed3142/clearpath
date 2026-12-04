/** Confidence (0–1, a sample value) as a thin meter plus the number. */
export function ConfidenceMeter({ value }: { value: number }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span aria-hidden="true" className="relative h-1 w-14 shrink-0 overflow-hidden rounded-full bg-rule">
        <span className="absolute inset-y-0 left-0 rounded-full bg-ink-3" style={{ width: `${Math.round(value * 100)}%` }} />
      </span>
      <span className="text-sm text-ink-2 tabular-nums">{value.toFixed(2)}</span>
    </span>
  );
}
