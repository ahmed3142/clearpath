"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { CircleAlert, CircleCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { LiveBoe } from "@/lib/api/boe";
import type { HsOption } from "@/lib/api/hs";
import type { HsCodeInfo, HsResolution } from "@/lib/declaration";
import { bdt, count, usd } from "@/lib/format";
import type { DeclarationLine } from "@/lib/current-declaration";
import { cx } from "@/lib/cx";
import { CANDIDATE_COLUMNS, CandidateOption } from "./CandidateOption";
import { codeCost, confirmedOption, withOwnCodes, type CodeOption, type TaxSpread } from "./classify-options";
import { Explain } from "@/components/app/Explain";
import { OwnCodeForm } from "./OwnCodeForm";
import { CodeCost } from "./WrongCodeCost";

type Props = {
  line: DeclarationLine;
  hs: HsResolution;
  /** Where the codes come from: the API (still waiting for it, or not reached), or the sample. */
  source: "live" | "loading" | "unavailable" | "sample";
  /** The line is from the agent's own invoice. */
  uploaded: boolean;
  invoiceNumber: string;
  /** The codes suggested for the line, best first. */
  suggested: readonly CodeOption[];
  /** The API's draft, for the tax of a confirmed code that is not among the suggestions. */
  boe?: LiveBoe;
  /** The sample agent's note on a line it confirmed. */
  agentNote?: string;
  /** The sample's own account of what the wrong code would cost, on its low-confidence line. */
  cost?: ReactNode;
  /** Print the column names above the codes: only the first line in the list does. */
  columns?: boolean;
  /** Looks up a code the agent typed. Absent when there is no API to ask. */
  lookUp?(code: string, signal: AbortSignal): Promise<HsOption>;
  onConfirm(code: HsCodeInfo): void;
};

function Status({ hs }: { hs: HsResolution }) {
  if (!hs.confirmed) {
    return (
      <span className="inline-flex h-7 items-center gap-1.5 text-sm font-medium whitespace-nowrap text-carbon-ink">
        <CircleAlert className="size-4" strokeWidth={1.5} aria-hidden="true" />
        Needs your confirmation
      </span>
    );
  }
  return (
    <span className="inline-flex h-7 items-center gap-1.5 text-sm whitespace-nowrap text-ink-2">
      <CircleCheck className="size-4 text-form" strokeWidth={1.5} aria-hidden="true" />
      {/* "Agent" here would read as an AI agent; the C&F agent is the user. */}
      {hs.byAgent ? "Confirmed by you" : "Confirmed"}
    </span>
  );
}

/** "1,200 pcs · USD 17,527.50 CIF". An uploaded line shows what its invoice prints. */
function amounts({ quantity, unit, cifUsd, lineValueUsd }: DeclarationLine, uploaded: boolean): string {
  const value = uploaded ? lineValueUsd : cifUsd;
  return [
    quantity === undefined ? "Quantity missing" : `${count(quantity)} ${unit.toLowerCase()}`,
    value === undefined ? "Value missing" : `${usd(value)} ${uploaded ? "on the invoice" : "CIF"}`,
  ].join(" · ");
}

/** "Line tax up ৳4,30,643, to ৳8,77,848" and its siblings. */
function taxSentence(from: CodeOption | undefined, to: CodeOption): string {
  if (to.manualReason) return "Duty not a percentage: work out by hand";
  if (to.taxBdt === undefined) return "Line tax not worked out";
  if (from?.taxBdt === undefined) return `Line tax ${bdt(to.taxBdt)}`;
  const change = to.taxBdt - from.taxBdt;
  if (change === 0) return `Line tax unchanged, ${bdt(to.taxBdt)}`;
  return `Line tax ${change > 0 ? "up" : "down"} ${bdt(Math.abs(change))}, to ${bdt(to.taxBdt)}`;
}

/** The short version of costSentence, for a line that is settled. */
function costLine({ low, high }: TaxSpread): string {
  return `As ${high.code}: ${bdt(high.taxBdt - low.taxBdt)} more tax than ${low.code}`;
}

/** One invoice line: its text as printed, the codes suggested for it, and the agent's pick. */
export function LineBlock({
  line,
  hs,
  source,
  uploaded,
  invoiceNumber,
  suggested,
  boe,
  agentNote,
  cost,
  columns = true,
  lookUp,
  onConfirm,
}: Props) {
  const headingId = useId();
  const groupName = useId();
  // Local, unsaved choice. Arrow keys move a radio group's selection, so choosing never
  // commits: the agent confirms with the button.
  const [draft, setDraft] = useState<string>();
  // A code the agent typed that the tariff has.
  const [typed, setTyped] = useState<HsOption>();
  // A settled line shows only its own code, and every line clips reasons to one line; this
  // shows every code in full.
  const [expanded, setExpanded] = useState(false);
  // Confirm and Keep unmount with the bar, so focus moves to the line's status instead of
  // dropping to <body>. (The confirm that completes the set moves it on to "Estimate duty".)
  const statusRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const live = source !== "sample";
  const options =
    source === "loading"
      ? []
      : withOwnCodes(suggested, live ? typed : undefined, confirmedOption(hs, line.lineNo, live, boe));
  const find = (code: string | undefined) => options.find((o) => o.code === code);
  // A choice whose code has left the list (the API failed, say) no longer stands.
  const chosen = find(draft) ?? find(hs.code);
  const pending = chosen !== undefined && chosen.code !== hs.code;
  const needsYou = !hs.confirmed;
  // A confirmed line with no unsaved choice: the codes not in Box 33 shrink to one line.
  const settled = hs.confirmed && !pending;
  const others = options.length - 1;
  const compared = live ? codeCost(options, hs.code) : undefined;

  function confirm() {
    if (!chosen) return;
    onConfirm(chosen);
    setDraft(undefined);
    statusRef.current?.focus();
  }

  function keep() {
    setDraft(undefined);
    statusRef.current?.focus();
  }

  async function check(code: string, signal: AbortSignal) {
    if (!find(code)) {
      const found = await lookUp?.(code, signal);
      if (!found || signal.aborted) return;
      setTyped(found);
    }
    setDraft(code);
    // The code is now a choice in the list above: go to it, so it is read out with its tax.
    requestAnimationFrame(() => listRef.current?.querySelector<HTMLInputElement>(`input[value="${code}"]`)?.focus());
  }

  return (
    <section
      id={`line-${line.lineNo}`}
      aria-labelledby={headingId}
      aria-busy={source === "loading"}
      className="@container scroll-mt-4 py-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <h2 id={headingId} className="text-base leading-snug font-medium text-ink">
            <span className="font-normal text-ink-2">Line {line.lineNo}</span> {line.shortName}
          </h2>
          <p className="text-sm text-ink-2 tabular-nums">{amounts(line, uploaded)}</p>
        </div>
        <div ref={statusRef} tabIndex={-1} className="rounded-[4px]">
          <Status hs={hs} />
        </div>
      </div>

      {/* A settled line folds down to its code; the invoice text comes back with the other codes. */}
      {settled && !expanded ? null : (
        <figure className="mt-3 border-l-2 border-rule-strong pl-3">
          <figcaption className="text-xs text-ink-2" title={`Commercial invoice ${invoiceNumber}`}>
            {line.row === undefined ? "Line you added" : `Invoice row ${line.row}`}
          </figcaption>
          <blockquote className="text-sm break-words text-ink">
            {line.rawText || "No description. Add it on the Extract step"}
          </blockquote>
        </figure>
      )}

      {agentNote ? (
        <Explain>
          <p className="mt-2 text-sm text-ink-2">Your note: {agentNote}</p>
        </Explain>
      ) : null}

      {cost ? <div className="mt-4">{cost}</div> : null}

      {options.length > 0 ? (
        <fieldset className="mt-4">
          <legend className="sr-only">
            HS code for line {line.lineNo}, {line.shortName}
          </legend>
          <div
            aria-hidden="true"
            className={cx(
              "-mx-3 hidden gap-x-3 border-b border-rule px-3 pb-1.5 text-xs text-ink-2",
              columns && "@xl:grid",
              live ? CANDIDATE_COLUMNS.live : CANDIDATE_COLUMNS.sample,
            )}
          >
            <span />
            <span>HS code</span>
            <span>Description</span>
            {live ? null : <span>Confidence</span>}
            <span className="text-right">TTI</span>
            {live ? <span className="text-right">Line tax</span> : null}
          </div>
          <div ref={listRef} className="-mx-3 mt-1 grid gap-px">
            {/* A settled line shows only its code; the others are one click away. */}
            {(settled && !expanded ? options.filter((o) => o.code === chosen?.code) : options).map((o) => (
              <CandidateOption
                key={o.code}
                option={o}
                live={live}
                name={groupName}
                checked={chosen?.code === o.code}
                inBox={hs.code === o.code}
                brief={settled && !expanded}
                full={expanded}
                onSelect={setDraft}
              />
            ))}
          </div>
          {settled || others > 0 || lookUp ? (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
              className="mt-1 inline-flex min-h-11 items-center pl-[calc(16px+0.75rem)] text-left text-sm text-ink-2 underline decoration-rule-strong underline-offset-[0.2em] transition-colors duration-150 ease-form hover:text-ink sm:min-h-8"
            >
              {settled
                ? expanded
                  ? "Show less"
                  : lookUp
                    ? "Details or another code"
                    : "Show details"
                : expanded
                  ? "Shorter reasons"
                  : "Full reasons"}
            </button>
          ) : null}
        </fieldset>
      ) : (
        <p className="mt-4 text-sm text-ink-2">
          {source === "loading"
            ? "Finding the closest codes…"
            : source === "unavailable"
              ? "No suggestions until the ClearPath API answers"
              : live
                ? "No code suggested. Enter one below"
                : "No codes for this line"}
        </p>
      )}

      {compared ? (
        settled ? (
          <p className="mt-2 text-sm text-ink-2">{costLine(compared)}</p>
        ) : (
          <div className="mt-4">
            <CodeCost cost={compared} confirmed={hs.code} />
          </div>
        )
      ) : null}

      {lookUp && source !== "loading" && (!settled || expanded) ? <OwnCodeForm lineNo={line.lineNo} onCheck={check} /> : null}

      {source !== "loading" && (needsYou || pending) ? (
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
          <Button onClick={confirm} disabled={!chosen}>
            {chosen ? `Confirm ${chosen.code}` : "Confirm HS code"}
          </Button>
          {pending && hs.confirmed ? (
            <Button variant="quiet" onClick={keep}>
              Keep {hs.code}
            </Button>
          ) : null}
          <p className="text-sm text-ink-2 tabular-nums" aria-live="polite">
            {chosen ? taxSentence(find(hs.code), chosen) : "Choose a code first"}
          </p>
        </div>
      ) : null}
    </section>
  );
}
