import { cx } from "@/lib/cx";

/** The quiet marker on a screen that shows the sample. Text, not a badge. */
export function SampleNote({ text, className }: { text: string; className?: string }) {
  return <p className={cx("text-xs text-ink-2", className)}>{text}</p>;
}
