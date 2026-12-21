import { cx } from "@/lib/cx";
import { sourceLabel, sourceShort } from "./source-label";

/** Citations as short links ("BTRC guideline · BSW manual"); the full name is the link's title. */
export function SourceLinks({ sources, className }: { sources: readonly string[]; className?: string }) {
  if (sources.length === 0) return null;
  return (
    <ul className={cx("flex flex-wrap gap-x-3 gap-y-1", className)}>
      {sources.map((s) => (
        <li key={s}>
          <a
            href={s}
            target="_blank"
            rel="noopener noreferrer"
            title={sourceLabel(s)}
            aria-label={`${sourceLabel(s)} (opens in a new tab)`}
            className="text-ink-2 underline decoration-rule-strong underline-offset-2 transition-colors duration-150 ease-form hover:text-ink hover:decoration-ink"
          >
            {sourceShort(s)}
          </a>
        </li>
      ))}
    </ul>
  );
}
