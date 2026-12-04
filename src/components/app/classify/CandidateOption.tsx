import { useId } from "react";
import { Info } from "lucide-react";
import { BoxTag } from "@/components/sad/BoxTag";
import { pct } from "@/lib/format";
import type { HsCandidate } from "@/lib/sample-data";
import { cx } from "@/lib/cx";
import { ConfidenceMeter } from "./ConfidenceMeter";
import { NoBreak } from "./NoBreak";

type Props = {
  candidate: HsCandidate;
  /** radio group name, shared by the line's three candidates */
  name: string;
  /** the radio is checked (the agent's current choice, saved or not) */
  checked: boolean;
  /** this code is the line's confirmed code, so it is the value in Box 33 */
  inBox: boolean;
  /** one-line row: code, First Schedule text (truncated), confidence and TTI, no reason */
  compact?: boolean;
  onSelect(code: string): void;
};

/** Column template shared by the candidate rows and their header (container ≥ 36rem). */
export const CANDIDATE_COLUMNS = "@xl:grid-cols-[16px_7.5rem_minmax(0,1fr)_6.25rem_4.5rem]";

/**
 * One suggested HS code as a radio option: NBR dotted code, First Schedule text (with its
 * parent heading when the line reads only "Other"), the one-line reason, confidence and TTI.
 * The radio is named by its code and description only; the rest describes it.
 */
export function CandidateOption({ candidate: c, name, checked, inBox, compact = false, onSelect }: Props) {
  const id = useId();
  const ids = {
    code: `${id}-code`,
    desc: `${id}-desc`,
    context: `${id}-context`,
    reason: `${id}-reason`,
    note: `${id}-note`,
    confidence: `${id}-confidence`,
    tti: `${id}-tti`,
  };
  const showContext = !compact && Boolean(c.context);
  const showNote = !compact && checked && Boolean(c.note);
  const describedBy = [
    showContext ? ids.context : null,
    compact ? null : ids.reason,
    showNote ? ids.note : null,
    ids.confidence,
    ids.tti,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <label
      className={cx(
        "grid cursor-pointer items-start gap-x-3 gap-y-1 rounded-[4px] px-3 transition-colors duration-150 ease-form",
        compact ? "py-2" : "py-2.5",
        "grid-cols-[16px_minmax(0,1fr)_auto] [grid-template-areas:'r_c_t'_'._d_d'_'._f_f']",
        CANDIDATE_COLUMNS,
        "@xl:[grid-template-areas:'r_c_d_f_t']",
        inBox ? "bg-form-tint/60" : checked ? "bg-raised/60" : "hover:bg-raised/60",
      )}
    >
      <input
        type="radio"
        name={name}
        value={c.code}
        checked={checked}
        onChange={() => onSelect(c.code)}
        aria-labelledby={`${ids.code} ${ids.desc}`}
        aria-describedby={describedBy}
        className="mt-[3px] size-4 cursor-pointer [grid-area:r]"
      />

      <span id={ids.code} className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 [grid-area:c]">
        <span className={cx("text-[15px] leading-snug font-medium", compact ? "text-ink-2" : "text-ink")}>{c.code}</span>
        {inBox ? <BoxTag n={33} /> : null}
      </span>

      <span id={ids.tti} className="text-right text-sm leading-snug [grid-area:t]">
        <span className="text-ink-2 @xl:sr-only">TTI </span>
        <span className={cx("font-medium", compact ? "text-ink-2" : "text-ink")}>{pct(c.ttiPct)}</span>
      </span>

      <span className="min-w-0 text-sm leading-snug [grid-area:d]">
        <span
          id={ids.desc}
          title={compact ? c.description : undefined}
          className={cx("block", compact ? "truncate text-ink-2" : "text-ink")}
        >
          {c.description}
        </span>
        {showContext ? (
          <span id={ids.context} className="mt-0.5 block text-xs text-ink-2">
            {c.context}
          </span>
        ) : null}
        {compact ? null : (
          <span id={ids.reason} className="mt-1 block text-ink-2">
            <NoBreak text={c.reason} />
          </span>
        )}
        {showNote ? (
          <span className="mt-1.5 flex gap-1.5 text-xs text-ink-2">
            <Info className="mt-px size-4 shrink-0 text-ink-3" strokeWidth={1.5} aria-hidden="true" />
            <span id={ids.note}>
              <NoBreak text={c.note ?? ""} />
            </span>
          </span>
        ) : null}
      </span>

      <span
        id={ids.confidence}
        className={cx("items-center gap-2 pt-0.5 [grid-area:f] @xl:pt-0", compact ? "hidden @xl:flex" : "flex")}
      >
        <ConfidenceMeter value={c.confidence} />
        <span className="text-xs text-ink-2 @xl:sr-only">confidence</span>
      </span>
    </label>
  );
}
