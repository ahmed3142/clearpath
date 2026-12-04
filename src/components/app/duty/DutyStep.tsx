"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CircleAlert } from "lucide-react";
import { RAIL_BOXES } from "@/components/app/DeclarationRail";
import { SadCell } from "@/components/sad/SadCell";
import { Button } from "@/components/ui/Button";
import { useDemo } from "@/lib/demo-store";
import { bdt, pct } from "@/lib/format";
import { stepBySlug } from "@/lib/steps";
import { DutyTable } from "./DutyTable";
import { dutyRows, dutySums, largestTaxLine, ROUTER_VAT_CODE } from "./duty-rows";
import { FormulaDisclosure } from "./FormulaDisclosure";
import { RouterVatWarning } from "./RouterVatWarning";
import { TaxStackChart } from "./TaxStackChart";
import { ValueBasis } from "./ValueBasis";

const ROUTER_LINE = 1;

const TERMS: Array<[string, string]> = [
  ["Assessable value (AV)", "The value customs taxes: the CIF price plus a 1% landing charge, converted to taka."],
  ["CD", "Customs duty, a percentage of the assessable value."],
  ["RD", "Regulatory duty, also on the assessable value. In FY2026-27 it is 5% on items whose customs duty is 25%."],
  ["SD", "Supplementary duty, on the assessable value plus CD and RD."],
  ["VAT", "Value added tax, on the assessable value plus CD, RD and SD."],
  ["AIT", "Advance income tax, collected at import on the assessable value."],
  ["AT", "Advance tax, collected at import on the same base as VAT."],
  ["TTI", "Total tax incidence: all six taxes together as a share of the assessable value."],
];

function boxLabel(n: number) {
  const b = RAIL_BOXES.find((x) => x.box === n);
  return { label: b?.label ?? `Box ${n}`, labelBn: b?.labelBn };
}

/** Step 4: the duty stack per line at the confirmed codes. Continuing fills Boxes 46 and 47. */
export function DutyStep() {
  const demo = useDemo();
  const router = useRouter();
  const chartTitleId = useId();
  const tableTitleId = useId();

  const rows = dutyRows(demo.hsPick);
  const sums = dutySums(rows);
  const waiting = rows.filter((r) => !r.confirmed);
  const [picked, setPicked] = useState<number>();
  const selectedNo = picked ?? largestTaxLine(rows);
  const selectedRow = rows.find((r) => r.line.lineNo === selectedNo) ?? rows[0];
  const router1 = rows.find((r) => r.line.lineNo === ROUTER_LINE);
  const showRouterVat = router1?.result.hsCode === ROUTER_VAT_CODE;

  const box46 = boxLabel(46);
  const box47 = boxLabel(47);
  const next = stepBySlug("permits");

  function continueToPermits() {
    demo.markDone("duty");
    router.push(next.href);
  }

  return (
    <div className="@container flex flex-col gap-8">
      <header className="flex flex-col gap-3">
        <h1 className="text-[28px] display sm:text-[32px]">
          Duty{" "}
          <span lang="bn" className="text-lg font-normal text-ink-2 [font-stretch:100%]">
            শুল্ক হিসাব
          </span>
        </h1>
        <p className="max-w-[64ch] text-ink-2">
          CD, RD, SD, VAT, AIT and AT for each line at the codes you confirmed, from the{" "}
          <span className="whitespace-nowrap">FY2026-27</span> operative tariff. Amounts are in taka.
        </p>
      </header>

      {waiting.length > 0 ? (
        <section className="-mt-4 rounded-card border border-carbon bg-carbon-tint px-4 py-3" aria-label="Codes waiting">
          <p className="flex items-start gap-2 text-sm text-ink">
            <CircleAlert className="mt-0.5 size-4 shrink-0 text-carbon-ink" strokeWidth={1.5} aria-hidden="true" />
            <span>
              <span className="font-medium text-carbon-ink">
                {waiting.map((w, i) => `${i === 0 ? "Line" : "line"} ${w.line.lineNo}, ${w.line.shortName},`).join(" and ")}{" "}
                {waiting.length === 1 ? "needs" : "need"} your confirmation.
              </span>{" "}
              {waiting.length === 1
                ? `Until you confirm its HS code, the line is counted at ${waiting[0].result.hsCode} and these totals are provisional.`
                : `Until you confirm their HS codes, the lines are counted at ${waiting.map((w) => w.result.hsCode).join(" and ")} and these totals are provisional.`}{" "}
              <Link
                href={`${stepBySlug("classify").href}#line-${waiting[0].line.lineNo}`}
                className="font-medium whitespace-nowrap text-carbon-ink underline"
              >
                Confirm it on the Classify step
              </Link>
            </span>
          </p>
        </section>
      ) : null}

      {demo.explain ? (
        <section aria-label="Plain-language notes" className="-mt-4 rounded-card bg-raised/60 px-4 py-3">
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

      <div className="flex flex-col gap-3">
        <div className="grid gap-px @2xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <SadCell
            box={46}
            label={box46.label}
            labelBn={box46.labelBn}
            value={
              <>
                <span className="block text-xl leading-tight font-medium">{bdt(sums.avBdt)}</span>
                <span className="mt-1 block text-xs font-normal text-ink-2">
                  {rows.length} items, CIF plus 1% landing charge
                </span>
              </>
            }
          />
          <SadCell
            box={47}
            label={box47.label}
            labelBn={box47.labelBn}
            value={
              <>
                <span className="block text-[28px] leading-none display-soft">{bdt(sums.totalTax)}</span>
                <span className="mt-1.5 block text-xs font-normal text-ink-2">
                  {pct(sums.effectivePct)} of assessable value · CD, RD, SD, VAT, AIT, AT
                  {waiting.length > 0 ? " · provisional" : ""}
                </span>
              </>
            }
          />
        </div>
        <p className="text-sm text-ink-2">
          Assessable value plus taxes: <span className="font-medium text-ink">{bdt(sums.avPlusTax)}</span>, before port,
          shipping-line, C&amp;F and bank charges.
        </p>
      </div>

      {showRouterVat && router1 ? (
        <RouterVatWarning code={ROUTER_VAT_CODE} ttiPct={router1.result.ttiPct} consignmentTax={sums.totalTax} />
      ) : null}

      <section aria-labelledby={chartTitleId} className="flex flex-col gap-3">
        <div>
          <h2 id={chartTitleId} className="text-lg display-soft">
            Taxes against value, line by line
          </h2>
          <p className="mt-1 max-w-[64ch] text-sm text-ink-2">
            Each bar is one invoice line: its assessable value, then each tax on it. Select a line to see its taxes
            split and worked through below.
          </p>
        </div>
        <TaxStackChart rows={rows} selected={selectedRow.line.lineNo} onSelect={setPicked} />
      </section>

      <section aria-labelledby={tableTitleId} className="flex flex-col gap-3">
        <div>
          <h2 id={tableTitleId} className="text-lg display-soft">
            Duty per line
          </h2>
          <p className="mt-1 text-sm text-ink-2">Amounts in taka. The rate sits under each tax.</p>
        </div>
        <DutyTable rows={rows} sums={sums} />
      </section>

      <ValueBasis sums={sums} />

      <FormulaDisclosure row={selectedRow} />

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-rule pt-4">
        <Button onClick={continueToPermits}>
          Check BSW permits
          <ArrowRight aria-hidden="true" />
        </Button>
        <p className="text-sm text-ink-2">
          {waiting.length > 0
            ? "Box 46 and Box 47 fill in the draft when you continue; Box 47 stays provisional until every code is confirmed"
            : "Box 46 and Box 47 fill in the draft when you continue"}
        </p>
      </div>
    </div>
  );
}
