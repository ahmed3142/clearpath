import { cx } from "@/lib/cx";

/** The quiet marker every app screen carries. Text, not a badge. */
export function SampleNote({ className }: { className?: string }) {
  return <p className={cx("text-xs text-ink-2", className)}>Round 1 prototype · sample data</p>;
}
