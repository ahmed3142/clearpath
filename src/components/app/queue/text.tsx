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

/** A name with its "(sample)" marker in the quiet text colour. */
export function SampleName({ value }: { value: string }) {
  const m = value.match(SAMPLE_MARK);
  if (!m) return <>{value}</>;
  return (
    <>
      {m[1]} <span className="font-normal text-ink-3">({m[2]})</span>
    </>
  );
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

/** Step page title: the step name with its Bangla name as a quiet second label. */
export function StepTitle({ label, labelBn, children }: { label: string; labelBn: string; children?: ReactNode }) {
  return (
    <div>
      <h1 className="text-[28px] display sm:text-[32px]">
        {label}{" "}
        <span lang="bn" className="text-lg font-normal text-ink-2 [font-stretch:100%]">
          {labelBn}
        </span>
      </h1>
      {children ? <div className="mt-2 max-w-[68ch] text-ink-2">{children}</div> : null}
    </div>
  );
}
