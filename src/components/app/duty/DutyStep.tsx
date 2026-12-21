"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CircleAlert } from "lucide-react";
import { SadCell } from "@/components/sad/SadCell";
import { Button } from "@/components/ui/Button";
import { sentence } from "@/components/app/boe/boe-model";
import { DraftPending, useDraftPending } from "@/components/app/DraftPending";
import { LiveStatus } from "@/components/app/LiveStatus";
import { STEP_BAR } from "@/components/app/step-bar";
import { Explain } from "@/components/app/Explain";
import { StepTitle } from "@/components/app/queue/text";
import { cx } from "@/lib/cx";
import { boxLabel } from "@/lib/sad-labels";
import { useDemo } from "@/lib/demo-store";
import { bdt, pct } from "@/lib/format";
import { useLiveBoe, useLiveDeclaration } from "@/lib/live-declaration";
import { stepBySlug } from "@/lib/steps";
import { DutyTable } from "./DutyTable";
import { countOf, dutyRows, dutySums, largestTaxLine, valueBasis } from "./duty-rows";
import { FormulaDisclosure } from "./FormulaDisclosure";
import { RouterVatWarning } from "./RouterVatWarning";
import { TaxStackChart } from "./TaxStackChart";
import { ValueBasis } from "./ValueBasis";
import { FORWARD } from "@/components/motion/PageTransition";

const TERMS: Array<[string, string]> = [
  ["Assessable value (AV)", "The value customs taxes: the CIF price plus a 1% landing charge, converted to taka."],
  ["CD", "Customs duty, a percentage of the assessable value."],
  ["RD", "Regulatory duty, also on the assessable value. In FY2026-27 it is 5% on items whose customs duty is 25%."],
  ["SD", "Supplementary duty, on the assessable value plus CD and RD."],
  ["VAT", "Value added tax, on the assessable value plus CD, RD and SD."],
  ["AT", "Advance tax, collected at import on the same base as VAT."],
  ["AIT", "Advance income tax, collected at import on the assessable value."],
  ["TTI", "Total tax incidence: all six taxes together as a share of the assessable value."],
];

/** Step 4: the duty stack per line at the confirmed codes. Continuing fills Boxes 46 and 47. */
export function DutyStep() {
  return useDraftPending() ? <DraftPending slug="duty" /> : <Duty />;
}

function Duty() {
  const demo = useDemo();
  const { declaration } = demo;
  const router = useRouter();
  const chartTitleId = useId();
  const tableTitleId = useId();

  const boe = useLiveBoe();
  // While the API works out a new answer, the figures on screen may be for earlier choices.
  const working = useLiveDeclaration().status === "loading";
  const rows = dutyRows(declaration, demo.hsPick, boe, demo.hsInfo);
  const sums = dutySums(rows);
  const waiting = rows.filter((r) => r.result && !r.confirmed);
  const untaxed = rows.filter((r) => !r.result);
  const anyTax = sums.taxedLines > 0;
  const [picked, setPicked] = useState<number>();
  const selectedNo = picked ?? largestTaxLine(rows);
  const selectedRow = rows.find((r) => r.line.lineNo === selectedNo) ?? rows[0];

  const box46 = boxLabel(46);
  const box47 = boxLabel(47);
  const next = stepBySlug("permits");
  const { label, labelBn } = stepBySlug("duty");

  function continueToPermits() {
    demo.markDone("duty");
    router.push(next.href, { transitionTypes: FORWARD });
  }

  const tag = "inline-flex h-6 items-center rounded-[4px] bg-carbon-tint px-2 text-xs font-medium text-carbon-ink";

  return (
    <div className="@container flex flex-col gap-8">
      <header className="flex flex-col gap-3">
        <StepTitle label={label} labelBn={labelBn}>
          <p>Import taxes per line at your confirmed codes</p>
        </StepTitle>
        <LiveStatus />
      </header>

      {waiting.length > 0 || untaxed.length > 0 || demo.explain ? (
        <div className="-mt-4 flex flex-col gap-2">
          {waiting.length > 0 ? (
            <section className="rounded-card border border-rule-strong bg-card px-4 py-3" aria-label="Codes waiting">
              <p className="flex items-start gap-2 text-sm text-ink">
                <CircleAlert className="mt-0.5 size-4 shrink-0 text-carbon-ink" strokeWidth={1.5} aria-hidden="true" />
                <span>
                  <span className="font-medium text-carbon-ink">
                    {waiting.length > 3
                      ? `${waiting.length} lines`
                      : waiting.map((w, i) => `${i === 0 ? "Line" : "line"} ${w.line.lineNo}`).join(" and ")}{" "}
                    {waiting.length === 1 ? "needs" : "need"} your confirmation
                  </span>{" "}
                  <span className="text-ink-2">
                    · counted at {waiting.length > 3 ? "first suggestions" : waiting.map((w) => w.hsCode).join(" and ")}
                  </span>{" "}
                  <Link
                    href={`${stepBySlug("classify").href}#line-${waiting[0].line.lineNo}`}
                    className="font-medium whitespace-nowrap text-carbon-ink underline decoration-carbon/60 hover:decoration-carbon-ink"
                  >
                    Review
                  </Link>
                </span>
              </p>
            </section>
          ) : null}

          {untaxed.length > 0 ? (
            <section className="rounded-card border border-rule-strong bg-card px-4 py-3" aria-label="Lines with no tax">
              <div className="flex items-start gap-2 text-sm text-ink">
                <CircleAlert className="mt-0.5 size-4 shrink-0 text-carbon-ink" strokeWidth={1.5} aria-hidden="true" />
                <div>
                  <p>
                    <span className="font-medium text-carbon-ink">No tax worked out for {sums.leftOut}</span>
                    {anyTax ? " · totals leave it out" : null}
                  </p>
                  <ul className="mt-1 flex flex-col gap-0.5 text-ink-2">
                    {untaxed.map((r) => (
                      <li key={r.line.lineNo}>
                        Line {r.line.lineNo}, {r.line.shortName}: {sentence(r.noTaxReason ?? "")}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>
          ) : null}

          {demo.explain ? (
            <section aria-label="Plain-language notes" className="rounded-card bg-raised px-4 py-3">
              <dl className="grid gap-x-6 gap-y-3 @2xl:grid-cols-2">
                {TERMS.map(([term, text]) => (
                  <div key={term}>
                    <dt className="text-sm font-medium text-ink">{term}</dt>
                    <dd className="text-sm text-ink-2">{text}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}
        </div>
      ) : null}

      <div
        aria-busy={working}
        className={cx("flex flex-col gap-10 transition-opacity duration-150 ease-form", working && "opacity-60")}
      >
        <div className="flex flex-col gap-3">
          <div className="grid gap-px @2xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <SadCell
              box={46}
              label={box46.label}
              labelBn={box46.labelBn}
              value={
                anyTax ? (
                  <>
                    <span className="block text-2xl leading-tight display-soft tabular-nums">{bdt(sums.avBdt)}</span>
                    <span className="mt-1 block text-xs font-normal text-ink-2">
                      {countOf(sums, rows, "items")}
                    </span>
                  </>
                ) : (
                  "Not worked out"
                )
              }
            />
            <SadCell
              box={47}
              label={box47.label}
              labelBn={box47.labelBn}
              value={
                anyTax ? (
                  <>
                    <span className="block text-4xl leading-tight display-soft tabular-nums">{bdt(sums.totalTax)}</span>
                    <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-normal text-ink-2">
                      {pct(sums.effectivePct)} of value
                      {sums.leftOut ? ` · leaves out ${sums.leftOut}` : ""}
                      {sums.provisional ? <span className={tag}>Provisional</span> : null}
                    </span>
                  </>
                ) : (
                  "Not worked out"
                )
              }
            />
          </div>
          {anyTax ? (
            <p className="text-sm text-ink-2">
              Value plus taxes{sums.leftOut ? ` for ${countOf(sums, rows, "lines")}` : ""}{" "}
              <span className="font-medium text-ink tabular-nums">{bdt(sums.avPlusTax)}</span>
              <Explain>, before port, shipping-line, C&amp;F and bank charges</Explain>
            </p>
          ) : null}
        </div>

        {rows.map((r) =>
          r.vatInDoubt && r.result ? (
            <RouterVatWarning
              key={r.line.lineNo}
              result={r.result}
              line={declaration.kind === "upload" ? r.line : undefined}
              consignmentTax={sums.totalTax}
              leftOut={sums.leftOut}
            />
          ) : null,
        )}

        {anyTax ? (
          <section aria-labelledby={chartTitleId} className="flex flex-col gap-4">
            <div>
              <h2 id={chartTitleId} className="text-xl display-soft">
                Taxes against value
              </h2>
              <Explain>
                <p className="mt-1 max-w-[64ch] text-sm text-ink-2">
                  Each bar is one invoice line: its assessable value, then each tax on it (CD, RD, SD, VAT, AT, AIT).
                  The figure at the bar end is the line&rsquo;s total tax. Select a line to see its taxes worked
                  through below.
                </p>
              </Explain>
            </div>
            <TaxStackChart rows={rows} selected={selectedRow.line.lineNo} onSelect={setPicked} />
          </section>
        ) : null}

        <section aria-labelledby={tableTitleId} className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id={tableTitleId} className="text-lg display-soft">
              Duty per line
            </h2>
            <p className="text-xs text-ink-2">Taka</p>
          </div>
          <DutyTable rows={rows} sums={sums} selected={selectedRow.line.lineNo} />
        </section>

        {anyTax ? <ValueBasis sums={sums} basis={valueBasis(boe)} declaration={declaration} /> : null}

        <FormulaDisclosure row={selectedRow} />
      </div>

      <div className={STEP_BAR}>
        <Button onClick={continueToPermits}>
          Check BSW permits
          <ArrowRight aria-hidden="true" />
        </Button>
        <p className="text-sm text-ink-2">
          Fills Box 46 and 47{sums.leftOut ? `, without ${sums.leftOut}` : ""}
        </p>
        {sums.provisional ? <span className={tag}>Box 47 provisional</span> : null}
      </div>
    </div>
  );
}
