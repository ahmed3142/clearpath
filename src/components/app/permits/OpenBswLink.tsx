import { ExternalLink } from "lucide-react";
import { cx } from "@/lib/cx";

export const BSW_URL = "https://bswnbr.gov.bd/";

/**
 * "Open BSW": an external link that looks like the secondary Button. The shared Button
 * renders external links with rel="noreferrer" only; this one sets rel="noopener
 * noreferrer" explicitly and says it opens a new tab.
 */
export function OpenBswLink({ className }: { className?: string }) {
  return (
    <a
      href={BSW_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={cx(
        "inline-flex h-11 items-center justify-center gap-2 rounded-control border border-rule-strong bg-card px-3.5 text-sm font-medium whitespace-nowrap text-ink transition-[border-color,color] duration-150 ease-form hover:border-form/50 hover:text-form-ink sm:h-9",
        className,
      )}
    >
      Open BSW
      <ExternalLink className="size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
      <span className="sr-only">(opens bswnbr.gov.bd in a new tab)</span>
    </a>
  );
}
