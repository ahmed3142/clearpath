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
import { codeCost, confirmedOption, costSentence, withOwnCodes, type CodeOption } from "./classify-options";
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
  /** Looks up a code the agent typed. Absent when there is no API to ask. */
  lookUp?(code: string, signal: AbortSignal): Promise<HsOption>;
  onConfirm(code: HsCodeInfo): void;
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

/** "1,200 pcs · USD 17,527.50 CIF". An uploaded line shows what its invoice prints. */
function amounts({ quantity, unit, cifUsd, lineValueUsd }: DeclarationLine, uploaded: boolean): string {
  const value = uploaded ? lineValueUsd : cifUsd;
  return [
    quantity === undefined ? "Quantity missing" : `${count(quantity)} ${unit.toLowerCase()}`,
    value === undefined ? "Value missing" : `${usd(value)} ${uploaded ? "on the invoice" : "CIF"}`,
  ].join(" · ");
}

/** "Tax on this line rises by ৳4,30,643, to ৳8,77,848" and its siblings. */
function taxSentence(from: CodeOption | undefined, to: CodeOption): string {
  if (to.manualReason) return "This code's duty is not a percentage, so work out this line's tax by hand";
  if (to.taxBdt === undefined) return "The tax on this line could not be worked out";
  if (from?.taxBdt === undefined) return `Tax on this line: ${bdt(to.taxBdt)}`;
  const change = to.taxBdt - from.taxBdt;
  if (change === 0) return `Tax on this line stays at ${bdt(to.taxBdt)}`;
  return `Tax on this line ${change > 0 ? "rises" : "falls"} by ${bdt(Math.abs(change))}, to ${bdt(to.taxBdt)}`;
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
  // Settled lines show the other codes as one-line rows; this shows them in full.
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
      className={cx(
        "@container scroll-mt-4 rounded-card border bg-card p-4 transition-colors duration-150 ease-form",
        needsYou ? "border-carbon/40" : "border-rule",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2 id={headingId} className="text-base leading-snug font-medium text-ink">
            <span className="font-normal text-ink-2">Line {line.lineNo}</span> {line.shortName}
          </h2>
          <p className="text-sm text-ink-2">
            {amounts(line, uploaded)}
          </p>
        </div>
        <div ref={statusRef} tabIndex={-1} className="rounded-[4px]">
          <Status hs={hs} />
        </div>
      </div>

      <figure className="mt-3 rounded-cell border border-rule bg-paper px-3 py-2">
        <figcaption className="text-xs text-ink-2">
          Commercial invoice {invoiceNumber}
          {line.row === undefined ? ", line you added" : `, row ${line.row}`}
        </figcaption>
        <blockquote className="mt-0.5 text-sm break-words text-ink">
          {line.rawText || "No description. Add it on the Extract step."}
        </blockquote>
      </figure>

      {agentNote ? <p className="mt-2 text-sm text-ink-2">Your note (sample): {agentNote}</p> : null}

      {cost ? <div className="mt-3">{cost}</div> : null}

      {options.length > 0 ? (
        <fieldset className="mt-3">
          <legend className="sr-only">
            HS code for line {line.lineNo}, {line.shortName}
          </legend>
          <div
            aria-hidden="true"
            className={cx(
              "hidden gap-x-3 px-3 pb-1 text-xs text-ink-2 @xl:grid",
              live ? CANDIDATE_COLUMNS.live : CANDIDATE_COLUMNS.sample,
            )}
          >
            <span />
            <span>HS code</span>
            <span>{live ? "Tariff wording and reason" : "First Schedule description and reason"}</span>
            {live ? null : <span>Confidence</span>}
            <span className="text-right">TTI</span>
            {live ? <span className="text-right">Tax on this line</span> : null}
          </div>
          <div ref={listRef} className="grid gap-1">
            {options.map((o) => (
              <CandidateOption
                key={o.code}
                option={o}
                live={live}
                name={groupName}
                checked={chosen?.code === o.code}
                inBox={hs.code === o.code}
                compact={settled && !expanded && chosen?.code !== o.code}
                onSelect={setDraft}
              />
            ))}
          </div>
          {settled && (others > 0 || lookUp) ? (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
              className="mt-1 ml-[calc(0.75rem+16px+0.75rem)] text-left text-sm text-ink-2 underline decoration-rule-strong underline-offset-[0.2em] hover:text-ink"
            >
              {lookUp
                ? expanded
                  ? "Show less"
                  : "Show every code in full, or enter another"
                : expanded
                  ? `Hide the reasons for the other ${others} codes`
                  : `Show the reasons for the other ${others} codes`}
            </button>
          ) : null}
        </fieldset>
      ) : (
        <p className="mt-3 text-sm text-ink-2">
          {source === "loading"
            ? "Looking for the closest codes…"
            : source === "unavailable"
              ? "No codes are suggested until the ClearPath API answers."
              : live
                ? "No code was suggested for this line. Enter one below."
              : "The sample has no codes for this line."}
        </p>
      )}

      {compared ? (
        settled ? (
          <p className="mt-2 px-3 text-sm text-ink">{costSentence(compared, hs.code)}</p>
        ) : (
          <div className="mt-3">
            <CodeCost cost={compared} confirmed={hs.code} />
          </div>
        )
      ) : null}

      {lookUp && source !== "loading" && (!settled || expanded) ? <OwnCodeForm lineNo={line.lineNo} onCheck={check} /> : null}

      {source !== "loading" && (needsYou || pending) ? (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-rule pt-3">
          <Button onClick={confirm} disabled={!chosen}>
            {chosen ? `Confirm ${chosen.code}` : "Confirm HS code"}
          </Button>
          {pending && hs.confirmed ? (
            <Button variant="quiet" onClick={keep}>
              Keep {hs.code}
            </Button>
          ) : null}
          <p className="text-sm text-ink-2" aria-live="polite">
            {chosen ? taxSentence(find(hs.code), chosen) : "Choose a code, then confirm it"}
          </p>
        </div>
      ) : null}
    </section>
  );
}
