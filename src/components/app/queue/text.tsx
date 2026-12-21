import type { ReactNode } from "react";
import { cx } from "@/lib/cx";

// Small text helpers shared by the queue, upload and extract screens (Task 3).

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** ISO date to "6 Dec 2026". Parsed by hand so server and client print the same string. */
export function shortDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

// The data module marks fictional names with a trailing "(sample)", "(sample address)"
// or "(fictional)". Keep the marker, but print it quietly so the name reads first.
const SAMPLE_MARK = /^(.*?)\s*\(((?:sample|fictional)[^)]*)\)$/;

/** "Dhanshiri Digital Ltd. (sample)" → "Dhanshiri Digital Ltd." */
export function withoutSampleMark(value: string): string {
  const m = value.match(SAMPLE_MARK);
  return m ? m[1] : value;
}

/** A name without its "(sample)" marker: the header says once that the screen shows sample data. */
export function SampleName({ value }: { value: string }) {
  return <>{withoutSampleMark(value)}</>;
}

/** Plain-language note shown while "Explain terms" is on. */
export function ExplainNote({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <div role="note" className={cx("rounded-card bg-raised px-4 py-3 text-sm text-ink-2", className)}>
      <p className="font-medium text-ink">{title}</p>
      <div className="mt-1 max-w-[72ch] space-y-1">{children}</div>
    </div>
  );
}

/**
 * Step page title: the step name with its Bangla name as a quiet second label, and at most one
 * short line under it (12 words or fewer). Anything longer goes in <Explain>.
 */
export function StepTitle({ label, labelBn, children }: { label: string; labelBn: string; children?: ReactNode }) {
  return (
    <div>
      <h1 className="flex flex-wrap items-baseline gap-x-3 text-[30px] display sm:text-[36px]">
        {label}
        <span lang="bn" className="bn text-lg font-normal text-ink-3 [font-stretch:100%]">
          {labelBn}
        </span>
      </h1>
      {children ? <div className="mt-1 max-w-[60ch] text-ink-2">{children}</div> : null}
    </div>
  );
}
