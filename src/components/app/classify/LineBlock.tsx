"use client";

import { useId, useRef, useState } from "react";
import { CircleAlert, CircleCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { candidateFor, type HsResolution } from "@/lib/declaration";
import { bdt, count, usd } from "@/lib/format";
import { consignment, type LineClassification, type LineItem } from "@/lib/sample-data";
import { cx } from "@/lib/cx";
import { CANDIDATE_COLUMNS, CandidateOption } from "./CandidateOption";
import { WrongCodeCost } from "./WrongCodeCost";

type Props = {
  cls: LineClassification;
  line: LineItem;
  hs: HsResolution;
  onConfirm(code: string): void;
};

function Status({ hs }: { hs: HsResolution }) {
  if (!hs.confirmed) {
    return (
      <span className="inline-flex h-7 items-center gap-1.5 rounded-[6px] bg-carbon-tint px-2 text-sm font-medium whitespace-nowrap text-carbon-ink">
        <CircleAlert className="size-4" strokeWidth={1.5} aria-hidden="true" />
        Needs your confirmation
      </span>
    );
  }
  return (
    <span className="inline-flex h-7 items-center gap-1.5 text-sm whitespace-nowrap text-ink-2">
      <CircleCheck className="size-4 text-ink-2" strokeWidth={1.5} aria-hidden="true" />
      {/* "Agent" here would read as an AI agent; the C&F agent is the user. */}
      {hs.byAgent ? "Confirmed by you" : "Confirmed earlier by you (sample)"}
    </span>
  );
}

/** "Tax on this line rises by ৳4,30,643, to ৳8,77,848" and its siblings. */
function taxChange(from: number, to: number): string {
  if (to === from) return `Tax on this line stays at ${bdt(to)}`;
  return to > from
    ? `Tax on this line rises by ${bdt(to - from)}, to ${bdt(to)}`
    : `Tax on this line falls by ${bdt(from - to)}, to ${bdt(to)}`;
}

/** One invoice line: its text as printed, the top three HS codes, and the agent's pick. */
export function LineBlock({ cls, line, hs, onConfirm }: Props) {
  const headingId = useId();
  const groupName = useId();
  // Local, unsaved choice. Arrow keys move a radio group's selection, so choosing never
  // commits: the agent confirms with the button.
  const [draft, setDraft] = useState<string>();
  // Settled lines show the other two codes as one-line rows; this shows them in full.
  const [expanded, setExpanded] = useState(false);
  // Confirm and Keep unmount with the bar, so focus moves to the line's status instead of
  // dropping to <body>. (The confirm that completes the set moves it on to "Estimate duty".)
  const statusRef = useRef<HTMLDivElement>(null);

  const selected = draft ?? hs.code;
  const selectedCandidate = selected ? candidateFor(cls, selected) : undefined;
  const pending = selected !== undefined && selected !== hs.code;
  const needsYou = !hs.confirmed;
  const agentNote = !cls.needsReview && !hs.byAgent ? cls.agentNote.replace(/^Confirmed\.\s*/, "") : null;
  // A confirmed line with no unsaved choice: the codes not in Box 33 shrink to one line.
  const settled = hs.confirmed && !pending;
  const others = cls.candidates.length - 1;

  function confirm() {
    if (!selected) return;
    onConfirm(selected);
    setDraft(undefined);
    statusRef.current?.focus();
  }

  function keep() {
    setDraft(undefined);
    statusRef.current?.focus();
  }

  return (
    <section
      id={`line-${cls.lineNo}`}
      aria-labelledby={headingId}
      className={cx(
        "@container scroll-mt-4 rounded-card border bg-card p-4 transition-colors duration-150 ease-form",
        needsYou ? "border-carbon/40" : "border-rule",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2 id={headingId} className="text-base leading-snug font-medium text-ink">
            <span className="font-normal text-ink-2">Line {cls.lineNo}</span> {line.shortName}
          </h2>
          <p className="text-sm text-ink-2">
            {count(line.quantity)} {line.unit.toLowerCase()} · {usd(line.cifUsd)} CIF
          </p>
        </div>
        <div ref={statusRef} tabIndex={-1} className="rounded-[4px]">
          <Status hs={hs} />
        </div>
      </div>

      <figure className="mt-3 rounded-cell border border-rule bg-paper px-3 py-2">
        <figcaption className="text-xs text-ink-2">
          Commercial invoice {consignment.invoice.number}, row {line.invoiceSource.row}
        </figcaption>
        <blockquote className="mt-0.5 text-sm break-words text-ink">{line.rawText}</blockquote>
      </figure>

      {agentNote ? <p className="mt-2 text-sm text-ink-2">Your note (sample): {agentNote}</p> : null}

      {cls.needsReview ? (
        <div className="mt-3">
          <WrongCodeCost cls={cls} line={line} hs={hs} />
        </div>
      ) : null}

      <fieldset className="mt-3">
        <legend className="sr-only">
          HS code for line {cls.lineNo}, {line.shortName}
        </legend>
        <div aria-hidden="true" className={cx("hidden gap-x-3 px-3 pb-1 text-xs text-ink-2 @xl:grid", CANDIDATE_COLUMNS)}>
          <span />
          <span>HS code</span>
          <span>First Schedule description and reason</span>
          <span>Confidence</span>
          <span className="text-right">TTI</span>
        </div>
        <div className="grid gap-1">
          {cls.candidates.map((c) => (
            <CandidateOption
              key={c.code}
              candidate={c}
              name={groupName}
              checked={selected === c.code}
              inBox={hs.code === c.code}
              compact={settled && !expanded && selected !== c.code}
              onSelect={setDraft}
            />
          ))}
        </div>
        {settled && others > 0 ? (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="mt-1 ml-[calc(0.75rem+16px+0.75rem)] text-sm text-ink-2 underline decoration-rule-strong underline-offset-[0.2em] hover:text-ink"
          >
            {expanded ? `Hide the reasons for the other ${others} codes` : `Show the reasons for the other ${others} codes`}
          </button>
        ) : null}
      </fieldset>

      {needsYou || pending ? (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-rule pt-3">
          <Button onClick={confirm} disabled={!selected}>
            {selected ? `Confirm ${selected}` : "Confirm HS code"}
          </Button>
          {pending && hs.confirmed ? (
            <Button variant="quiet" onClick={keep}>
              Keep {hs.code}
            </Button>
          ) : null}
          <p className="text-sm text-ink-2" aria-live="polite">
            {!selectedCandidate
              ? "Choose one of the three codes, then confirm it"
              : hs.candidate
                ? taxChange(hs.candidate.taxIfChosenBdt, selectedCandidate.taxIfChosenBdt)
                : `Tax on this line: ${bdt(selectedCandidate.taxIfChosenBdt)}`}
          </p>
        </div>
      ) : null}
    </section>
  );
}
