import { useId } from "react";
import { Info } from "lucide-react";
import { BoxTag } from "@/components/sad/BoxTag";
import { bdt, pct } from "@/lib/format";
import { cx } from "@/lib/cx";
import { useDemo } from "@/lib/demo-store";
import { nearestHeading, type CodeOption } from "./classify-options";
import { ConfidenceMeter } from "./ConfidenceMeter";
import { NoBreak } from "./NoBreak";

type Props = {
  option: CodeOption;
  /** The codes are the API's: show the tax in taka. The sample shows its sample confidence instead. */
  live: boolean;
  /** radio group name, shared by the line's codes */
  name: string;
  /** the radio is checked (the agent's current choice, saved or not) */
  checked: boolean;
  /** this code is the line's confirmed code, so it is the value in Box 33 */
  inBox: boolean;
  /** one-line row: code, First Schedule text (truncated) and the figures, no reason */
  compact?: boolean;
  /** the line is settled: no reason, only the description and a one-line note */
  brief?: boolean;
  /** reasons and notes in full, instead of clipped to one line */
  full?: boolean;
  onSelect(code: string): void;
};

/** A note's or reason's first sentence: the point itself. The rest shows with the codes in full. */
function firstSentence(text: string): string {
  return text.match(/^(.+?\.)\s+(?=[A-Z"“])/)?.[1] ?? text;
}

/** The sample's heading sentence up to its first comma: "Under 94.05: Chandeliers and other … fittings". */
function firstClause(text: string): string {
  return text.split(", ")[0];
}

/** Column templates shared by the candidate rows and their header (container ≥ 36rem). */
export const CANDIDATE_COLUMNS = {
  sample: "@xl:grid-cols-[16px_7.5rem_minmax(0,1fr)_6.25rem_4.5rem]",
  live: "@xl:grid-cols-[16px_7.5rem_minmax(0,1fr)_4.5rem_6.25rem]",
} as const;

/**
 * One suggested HS code as a radio option: NBR dotted code, First Schedule text (with its
 * parent heading when the line reads only "Other"), the one-line reason and the total tax, as
 * a percentage and, for the API's codes, in taka on this line.
 * The radio is named by its code and description only; the rest describes it.
 */
export function CandidateOption({
  option: c,
  live,
  name,
  checked,
  inBox,
  compact = false,
  brief = false,
  full = false,
  onSelect,
}: Props) {
  const id = useId();
  const ids = {
    code: `${id}-code`,
    desc: `${id}-desc`,
    context: `${id}-context`,
    reason: `${id}-reason`,
    note: `${id}-note`,
    manual: `${id}-manual`,
    path: `${id}-path`,
    figure: `${id}-figure`,
    tti: `${id}-tti`,
  };
  // The tariff heading above the code is context, not the answer: with "Full reasons" or Explain terms.
  const { explain } = useDemo();
  const showContext = !compact && Boolean(c.context) && (full || explain);
  const showReason = !compact && !brief;
  // One line each unless the agent asked for them in full (two on a narrow card).
  const clip = full ? "" : "line-clamp-2 @xl:line-clamp-1";
  const note = c.note ?? c.valuationNote;
  const showNote = !compact && checked && Boolean(note);
  const heading = nearestHeading(c.context);
  // The whole path above the code, to compare while the choice is still open.
  const showPath = live && checked && !compact && !inBox && Boolean(c.context);
  const showManual = !compact && Boolean(c.manualReason);
  const describedBy = [
    showContext ? ids.context : null,
    showReason ? ids.reason : null,
    showManual ? ids.manual : null,
    showNote ? ids.note : null,
    showPath ? ids.path : null,
    ids.figure,
    ids.tti,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <label
      className={cx(
        "grid cursor-pointer items-start gap-x-3 gap-y-1 rounded-[4px] px-3 transition-colors duration-150 ease-form",
        compact ? "py-2" : "py-2.5",
        "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-[-2px] has-[:focus-visible]:outline-form has-[:focus-visible]:outline-solid",
        "grid-cols-[16px_minmax(0,1fr)_auto] [grid-template-areas:'r_c_t'_'._d_d'_'._f_f']",
        live ? CANDIDATE_COLUMNS.live : CANDIDATE_COLUMNS.sample,
        live ? "@xl:[grid-template-areas:'r_c_d_t_f']" : "@xl:[grid-template-areas:'r_c_d_f_t']",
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
        <span className={cx("text-base leading-snug font-medium tabular-nums", compact ? "text-ink-2" : "text-ink")}>
          {c.code}
        </span>
        {inBox ? <BoxTag n={33} /> : null}
      </span>

      <span id={ids.tti} className="text-right text-base leading-snug tabular-nums [grid-area:t]">
        <span className="text-ink-2 @xl:sr-only">TTI </span>
        <span className={cx("font-medium", compact ? "text-ink-2" : "text-ink")}>
          {c.ttiPct === null ? "By hand" : pct(c.ttiPct)}
        </span>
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
          <span
            id={ids.context}
            title={full ? undefined : c.context}
            className={cx("mt-0.5 text-xs text-ink-2", full ? (live ? "line-clamp-2" : "block") : "line-clamp-1")}
          >
            {/* The API gives the whole path of headings, the sample its own sentence. */}
            {c.context?.includes(" > ") || live ? `Under: ${heading}` : full ? c.context : firstClause(c.context ?? "")}
          </span>
        ) : null}
        {showReason ? (
          <span id={ids.reason} title={full ? undefined : c.reason} className={cx("mt-0.5 text-ink-2", full ? "block" : clip)}>
            <NoBreak text={full ? c.reason : firstSentence(c.reason)} />
          </span>
        ) : null}
        {showManual ? (
          <span id={ids.manual} className="mt-1 block text-ink">
            {c.manualReason}
          </span>
        ) : null}
        {showNote ? (
          <span className="mt-1 flex gap-1.5 text-xs text-ink-2">
            <Info className="size-4 shrink-0 text-ink-3" strokeWidth={1.5} aria-hidden="true" />
            <span id={ids.note} title={full ? undefined : note} className={full ? undefined : "line-clamp-1 pt-px"}>
              <NoBreak text={full ? (note ?? "") : firstSentence(note ?? "")} />
            </span>
          </span>
        ) : null}
        {showPath ? (
          <span id={ids.path} className="mt-1.5 block text-xs text-ink-2">
            Full heading: {c.context}
          </span>
        ) : null}
      </span>

      {live ? (
        <span id={ids.figure} className="text-sm leading-snug tabular-nums [grid-area:f] @xl:text-right">
          <span className="text-ink-2 @xl:sr-only">Line tax </span>
          <span className={cx("font-medium", compact || c.taxBdt === undefined ? "text-ink-2" : "text-ink")}>
            {c.taxBdt === undefined ? "Not worked out" : bdt(c.taxBdt)}
          </span>
        </span>
      ) : (
        <span
          id={ids.figure}
          className={cx("items-center gap-2 pt-0.5 [grid-area:f] @xl:pt-0", compact ? "hidden @xl:flex" : "flex")}
        >
          {c.confidence === undefined ? null : (
            <>
              <ConfidenceMeter value={c.confidence} />
              <span className="text-xs text-ink-2 @xl:sr-only">confidence</span>
            </>
          )}
        </span>
      )}
    </label>
  );
}
