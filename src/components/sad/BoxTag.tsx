import { cx } from "@/lib/cx";

type BoxTagProps = {
  /** SAD box number, e.g. 33 or "37a" */
  n: number | string;
  /** optional Bangla box name, shown after the number */
  bn?: string;
  className?: string;
};

/**
 * The SAD box number a value lands in. The signature detail: it appears on every value
 * that goes into the declaration, and nowhere else.
 */
export function BoxTag({ n, bn, className }: BoxTagProps) {
  return (
    <span
      className={cx(
        "inline-flex h-[18px] shrink-0 items-center gap-1 rounded-cell border border-form/45 bg-card px-1 text-[11px] leading-none font-medium text-form-ink tabular-nums",
        className,
      )}
    >
      <span className="sr-only">Box </span>
      <span>{n}</span>
      {bn ? (
        <span lang="bn" className="bn font-normal text-ink-2">
          {bn}
        </span>
      ) : null}
    </span>
  );
}
