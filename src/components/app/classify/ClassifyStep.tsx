"use client";

import { useEffect, useId, useState } from "react";
import { apiBase } from "@/lib/api/client";
import { fetchCode } from "@/lib/api/hs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CircleAlert, CircleCheck, Info } from "lucide-react";
import { StatusLine } from "@/components/app/LiveStatus";
import { ExplainNote, StepTitle } from "@/components/app/queue/text";
import { andList } from "@/components/app/permits/permit-view";
import { Stamp } from "@/components/sad/Stamp";
import { Button } from "@/components/ui/Button";
import { STEP_BAR } from "@/components/app/step-bar";
import { useDemo } from "@/lib/demo-store";
import {
  allHsConfirmed,
  classificationFor,
  lineByNo,
  lineKey,
  resolveHs,
  type ClassifiedLine,
  type HsCodeInfo,
  type HsResolution,
} from "@/lib/declaration";
import { useLiveBoe } from "@/lib/live-declaration";
import { useLiveSuggestions } from "@/lib/live-suggestions";
import { confidenceBands, consignment, sampleNotes } from "@/lib/sample-data";
import { Explain } from "@/components/app/Explain";
import type { DeclarationLine } from "@/lib/current-declaration";
import { detailId, headerId, LINES_ID, parseNumber } from "@/lib/uploaded";
import { stepBySlug } from "@/lib/steps";
import { fx, noteText } from "@/lib/format";
import { sampleOptions } from "./classify-options";
import { LineBlock } from "./LineBlock";
import { pressBox33Stamp } from "./stamp-box33";
import { WrongCodeCost } from "./WrongCodeCost";
import { BACK, FORWARD } from "@/components/motion/PageTransition";

type Term = [string, string];

const TERMS: Term[] = [
  [
    "HS code",
    "The number customs uses to identify a product. It sets the duty rates and which permits apply, and it goes in Box 33 of the Bill of Entry.",
  ],
  [
    "First Schedule description",
    "The legal wording of the tariff line, as NBR prints it. A line that reads only “Other” shows its parent heading underneath.",
  ],
  [
    "TTI",
    "Total tax incidence: all import taxes together as a share of the assessable value. 64.25% means ৳64.25 of tax on every ৳100 of value.",
  ],
];

const SAMPLE_TERM: Term = [
  "Confidence",
  `A score from 0 to 1 for each suggested code. Below ${confidenceBands.medium.toFixed(2)} the line waits for you to confirm it. The scores are estimates, not measured accuracy.`,
];

const LIVE_TERM: Term = [
  "The order of the codes",
  "Our model puts the tariff lines in order by how close their wording is to the invoice text. First does not mean certain, and the order says nothing about how likely a code is to be right.",
];

/** "checked 4 Dec 2026", from the sample's source note. */
const tariffChecked = noteText(sampleNotes.tariff.match(/checked .+$/)?.[0] ?? "");

type Row = { line: DeclarationLine; cls: ClassifiedLine; hs: HsResolution };

/** The field to fill in for the first thing taxes in taka still need (see taxMoney). */
function moneyField(needs: readonly string[]): string {
  const field: Record<string, string> = {
    "the amounts in US dollars": headerId("currency"),
    "the exchange rate": detailId("exchangeRate"),
    "the freight": headerId("freightUsd"),
    "the insurance": headerId("insuranceUsd"),
  };
  return field[needs[0]] ?? LINES_ID;
}

/** The sample agent's note, on a line it confirmed and the user has not changed. */
function presetNote({ cls, hs }: Row): string | undefined {
  return hs.confirmed && !hs.byAgent && !cls.needsReview ? cls.agentNote?.replace(/^Confirmed\.\s*/, "") : undefined;
}

/** The sample's cost of the wrong code, unless the line carries a code the sample cannot compare. */
function wrongCodeCost({ line, hs }: Row) {
  const sample = classificationFor(line.lineNo);
  const item = lineByNo(line.lineNo);
  if (!item || !sample?.needsReview || (hs.confirmed && !hs.candidate)) return undefined;
  return <WrongCodeCost cls={sample} line={item} hs={hs} />;
}

/** Step 3: confirm an HS code for every invoice line. Confirming the last one stamps Box 33. */
export function ClassifyStep() {
  const demo = useDemo();
  const router = useRouter();
  const [stampTick, setStampTick] = useState(0);
  const [announcement, setAnnouncement] = useState("");
  const estimateId = useId();
  const { label, labelBn } = stepBySlug("classify");

  const live = useLiveSuggestions();
  const boe = useLiveBoe();
  const base = apiBase();
  const { declaration } = demo;
  const uploaded = declaration.kind === "upload";
  // An uploaded invoice has no sample codes to fall back on: without the API it has none.
  const source =
    live.status === "live" || live.status === "loading" ? live.status : uploaded ? "unavailable" : "sample";

  // On the sample, the line that needs the agent's decision comes first, so it is on the first
  // screen. Ordered by the data's needsReview flag, not by state, so it stays put once
  // confirmed. The API's suggestions all need a decision, so they keep the invoice's order.
  const rows: Row[] = live.lines.map((line) => {
    const cls = declaration.classifications.find((c) => c.lineNo === line.lineNo) ?? { lineNo: line.lineNo };
    return { line, cls, hs: resolveHs(cls, demo.hsPick, demo.hsInfo) };
  });
  const resolutions =
    source === "sample" ? rows.sort((a, b) => Number(b.cls.needsReview ?? 0) - Number(a.cls.needsReview ?? 0)) : rows;
  const confirmedCount = resolutions.filter((r) => r.hs.confirmed).length;
  const total = resolutions.length;
  const allConfirmed = total > 0 && confirmedCount === total;
  const waiting = resolutions.filter((r) => !r.hs.confirmed);

  // After the confirm that completes the set: the confirm button has unmounted, so focus
  // moves on to the now-enabled "Estimate duty"; then the stamp presses once the rail has
  // re-rendered into its stamped state.
  useEffect(() => {
    if (stampTick === 0) return;
    document.getElementById(estimateId)?.focus();
    const frame = requestAnimationFrame(() => pressBox33Stamp());
    return () => cancelAnimationFrame(frame);
  }, [stampTick, estimateId]);

  const entered = uploaded ? parseNumber(declaration.upload.details.exchangeRate) : undefined;
  const rateUsed = !uploaded
    ? `USD 1 = BDT ${fx(consignment.exchangeRate.usdBdt)}`
    : entered === undefined
      ? "Exchange rate not entered"
      : `USD 1 = BDT ${fx(entered)}`;

  function confirm(line: DeclarationLine, picked: HsCodeInfo) {
    const key = lineKey(line.lineNo);
    const all = rows.map((r) => r.cls);
    const completes =
      !allHsConfirmed(demo.hsPick, all) && allHsConfirmed({ ...demo.hsPick, [key]: picked.code }, all);
    demo.confirmHs(key, picked);
    if (completes) {
      // Classification is complete: Box 33 fills and is stamped in the draft.
      demo.markDone("classify");
      setStampTick((t) => t + 1);
      setAnnouncement(
        `${picked.code} confirmed for ${line.shortName}. All ${total} HS codes are confirmed and Box 33 is stamped in the draft.`,
      );
    } else {
      setAnnouncement(`${picked.code} confirmed for ${line.shortName}.`);
    }
  }

  function estimateDuty() {
    demo.markDone("classify");
    router.push(stepBySlug("duty").href, { transitionTypes: FORWARD });
  }

  if (total === 0) {
    return (
      <div className="flex flex-col gap-6">
        <StepTitle label={label} labelBn={labelBn}>
          <p>The invoice has no lines yet</p>
        </StepTitle>
        <div>
          <Button href={`${stepBySlug("extract").href}#${LINES_ID}`} transitionTypes={BACK}>
            Add invoice lines
            <ArrowRight aria-hidden="true" />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-3">
        <StepTitle label={label} labelBn={labelBn}>
          <p>
            {source === "sample" ? "Confirm an HS code for each line" : "Three closest codes per line. Confirm each one"}
          </p>
        </StepTitle>
        <StatusLine live={live} working="Finding codes…" done="Live from the ClearPath API" />
        {source === "sample" ? null : (
          <p className="flex items-center gap-2 text-sm text-ink-2">
            <Info className="size-4 shrink-0 text-ink-3" strokeWidth={1.5} aria-hidden="true" />
            Right code in the top three: 46% in our test
          </p>
        )}
        {source === "sample" ? null : (
          <Explain>
            <ExplainNote title="How good the suggestions are" className="max-w-[72ch]">
              <p>
                In our own test on 191 products, the right code was among the three suggested for 88 (46%), and first
                for 51. Compare the tariff wording with the goods before you confirm, and enter another code if none
                fits.
              </p>
            </ExplainNote>
          </Explain>
        )}
        {live.invoice.needs ? (
          <p className="text-sm text-ink">
            <span className="font-medium">No taxes in taka yet:</span> add {andList(live.invoice.needs)}.{" "}
            <Link
              href={`${stepBySlug("extract").href}#${moneyField(live.invoice.needs)}`}
              className="font-medium underline decoration-rule-strong hover:decoration-ink"
            >
              Go to Extract
            </Link>
          </p>
        ) : null}
        {live.suggestions?.taxError ? (
          <p role="alert" className="text-sm text-ink">
            <span className="font-medium">Some taxes in taka are missing.</span> {live.suggestions.taxError}{" "}
            <button type="button" onClick={live.retry} className="font-medium underline decoration-rule-strong hover:decoration-ink">
              Try again
            </button>
          </p>
        ) : null}
        {allConfirmed ? (
          <p className="flex items-center gap-2 text-sm text-ink">
            <CircleCheck className="size-4 shrink-0 text-form" strokeWidth={1.5} aria-hidden="true" />
            All {total} codes confirmed · Box 33 stamped in the draft
          </p>
        ) : (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
            <span className="text-ink tabular-nums">
              {confirmedCount} of {total} confirmed
            </span>
            <a
              href={`#line-${waiting[0].line.lineNo}`}
              className="inline-flex min-h-7 items-center gap-1.5 font-medium text-carbon-ink underline decoration-carbon/50 underline-offset-[0.2em] transition-colors duration-150 ease-form hover:decoration-carbon-ink"
            >
              <CircleAlert className="size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
              {waiting.length === 1
                ? `Line ${waiting[0].line.lineNo} needs your confirmation`
                : `${waiting.length} lines need your confirmation`}
            </a>
          </p>
        )}
      </header>

      {demo.explain ? (
        <section aria-label="Plain-language notes" className="rounded-card bg-raised/60 px-4 py-3">
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {[...TERMS, source === "sample" ? SAMPLE_TERM : LIVE_TERM].map(([term, text]) => (
              <div key={term}>
                <dt className="text-sm font-medium text-ink">{term}</dt>
                <dd className="text-sm text-ink-2">{text}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      <ol className="flex flex-col border-t border-rule">
        {resolutions.map((row, i) => {
          const { line, cls, hs } = row;
          return (
            // Keyed by what the codes are for, so a changed line drops a half-made choice.
            <li key={`${line.lineNo} ${line.lineValueUsd} ${line.rawText}`} className="border-b border-rule">
              <LineBlock
                line={line}
                hs={hs}
                source={source}
                suggested={source === "sample" ? sampleOptions(cls) : (live.suggestions?.byLine[line.lineNo] ?? [])}
                boe={boe}
                agentNote={source === "sample" ? presetNote(row) : undefined}
                cost={source === "sample" ? wrongCodeCost(row) : undefined}
                columns={i === 0}
                uploaded={uploaded}
                invoiceNumber={declaration.invoiceNumber}
                lookUp={
                  base && (source === "live" || source === "unavailable")
                    ? (code, signal) => fetchCode(base, live.invoice, line.lineNo, code, signal)
                    : undefined
                }
                onConfirm={(code) => confirm(line, code)}
              />
            </li>
          );
        })}
      </ol>

      <div className="flex flex-col gap-1 text-xs text-ink-2">
        {source === "sample" ? (
          <p>
            NBR tariff <span className="whitespace-nowrap">FY2026-27</span> · {tariffChecked}
          </p>
        ) : (
          <>
            <p>
              NBR tariff <span className="whitespace-nowrap">FY2026-27</span> · {rateUsed}
            </p>
            <Explain>
              <p>
                Line tax is CD, RD, SD, VAT, AT and AIT at the code&apos;s rates. Freight and insurance are split over
                the lines by value.
              </p>
            </Explain>
          </>
        )}
      </div>

      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>

      <div className={STEP_BAR}>
        <Button id={estimateId} onClick={estimateDuty} disabled={!allConfirmed}>
          Estimate duty
          <ArrowRight aria-hidden="true" />
        </Button>
        <p className="text-sm text-ink-2">
          {allConfirmed
            ? `${total} of ${total} codes confirmed`
            : waiting.length === 1
              ? "1 code left to confirm"
              : `${waiting.length} codes left to confirm`}
        </p>
        {allConfirmed ? (
          // Below lg the rail is in a closed drawer, so Box 33's stamp is echoed here, where
          // focus lands after the last confirm. pressBox33Stamp() presses it.
          <span data-box33-echo="" className="lg:hidden">
            <Stamp tone="form" size="sm" text="Box 33 confirmed" />
          </span>
        ) : null}
      </div>
    </div>
  );
}
