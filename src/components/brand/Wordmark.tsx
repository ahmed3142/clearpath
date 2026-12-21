import Link from "next/link";
import { cx } from "@/lib/cx";

function Mark() {
  return (
    <svg viewBox="0 0 20 20" className="size-5 shrink-0" aria-hidden="true">
      <rect x="1" y="1" width="18" height="18" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <rect x="1" y="1" width="8" height="6" rx="1" fill="currentColor" />
      <path d="M5 12.5h10M5 15.5h6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/**
 * ClearPath wordmark: a SAD cell with its box tag, then the name in wide Anek.
 * `compact` shows only the mark on phones, where the app header needs the room for its controls.
 */
export function Wordmark({
  href = "/",
  compact = false,
  className,
}: {
  href?: string | null;
  compact?: boolean;
  className?: string;
}) {
  const content = (
    <>
      <span className="text-form">
        <Mark />
      </span>
      <span
        className={cx(
          "text-[17px] leading-none font-semibold tracking-[-0.01em] text-ink [font-stretch:118%]",
          compact && "max-sm:hidden",
        )}
      >
        ClearPath
      </span>
    </>
  );
  const classes = cx("inline-flex min-h-11 items-center gap-2 rounded-control", compact && "max-sm:min-w-11", className);
  if (href === null) return <span className={classes}>{content}</span>;
  return (
    <Link href={href} className={classes} aria-label="ClearPath home">
      {content}
    </Link>
  );
}
