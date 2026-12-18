import { ChevronRight } from "lucide-react";
import { sentence } from "@/components/app/boe/boe-model";
import { bdt, fx, pct, usd } from "@/lib/format";
import { consignment, validations } from "@/lib/sample-data";
import type { DutyRow } from "./duty-rows";

const FORMULA: Array<[string, string]> = [
  ["Assessable value (AV)", "(CIF + landing charge of 1% of CIF) × exchange rate"],
  ["CD", "AV × CD rate"],
  ["RD", "AV × RD rate"],
  ["SD", "(AV + CD + RD) × SD rate"],
  ["VAT", "(AV + CD + RD + SD) × VAT rate"],
  ["AT", "(AV + CD + RD + SD) × AT rate"],
  ["AIT", "AV × AIT rate"],
  ["TTI", "total tax ÷ AV"],
];

const VALUATION_RULES_URL = validations.find((v) => v.id === "freight-cap")?.source;
const TAX_BASES_URL = "https://assets.kpmg.com/content/dam/kpmg/bd/pdf/Tax/Bangladesh_Tax_2026.pdf";
const TARIFF_URL = "https://bangladeshcustoms.gov.bd/trade_info/operating_center";

/** "How this is calculated": the formula, then the selected line worked through with its own figures. */
export function FormulaDisclosure({ row }: { row: DutyRow }) {
  const r = row.result;
  const steps: Array<[string, string, string]> = r
    ? [
        ["AV", `(${usd(r.cifUsd)} + ${usd(r.landingChargeUsd)}) × ${fx(r.exchangeRate)}`, bdt(r.avBdt)],
        ["CD", `${pct(r.rates.cd)} of ${bdt(r.avBdt)}`, bdt(r.cd)],
        ["RD", `${pct(r.rates.rd)} of ${bdt(r.avBdt)}`, bdt(r.rd)],
        ["SD", `${pct(r.rates.sd)} of ${bdt(r.sdBase)}`, bdt(r.sd)],
        ["VAT", `${pct(r.rates.vat)} of ${bdt(r.vatBase)}`, bdt(r.vat)],
        ["AT", `${pct(r.rates.at)} of ${bdt(r.vatBase)}`, bdt(r.at)],
        ["AIT", `${pct(r.rates.ait)} of ${bdt(r.avBdt)}`, bdt(r.ait)],
      ]
    : [];

  return (
    <details className="group rounded-card border border-rule bg-card">
      <summary className="flex h-12 cursor-pointer list-none items-center gap-2 rounded-card px-4 text-sm font-medium text-ink hover:bg-raised/50 [&::-webkit-details-marker]:hidden">
        <ChevronRight
          className="size-4 shrink-0 text-ink-2 transition-transform duration-150 ease-form group-open:rotate-90"
          strokeWidth={1.5}
          aria-hidden="true"
        />
        How this is calculated
      </summary>

      <div className="@container border-t border-rule px-4 pt-4 pb-5">
        <div className="grid gap-6 @2xl:grid-cols-2">
          <div>
            <h3 className="text-sm font-medium text-ink">The method</h3>
            <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
              {FORMULA.map(([term, expr]) => (
                <div key={term} className="contents">
                  <dt className="font-medium text-ink">{term}</dt>
                  <dd className="text-ink-2">{expr}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div>
            <h3 className="text-sm font-medium text-ink">
              Worked through: line {row.line.lineNo}, {row.line.shortName}
              {row.hsCode ? `, ${row.hsCode}` : ""}
            </h3>
            {r ? (
              <>
                {/* No column gap, so the total's top rule runs unbroken across the three cells. */}
                <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)_auto] gap-y-1.5 text-sm tabular-nums">
                  {steps.map(([term, expr, value]) => (
                    <div key={term} className="contents">
                      <dt className="pr-3 font-medium text-ink">{term}</dt>
                      <dd className="min-w-0 pr-3 text-ink-2">{expr}</dd>
                      <dd className="text-right text-ink">{value}</dd>
                    </div>
                  ))}
                  <div className="contents">
                    <dt className="border-t border-rule pt-1.5 pr-3 font-medium text-ink">Total</dt>
                    <dd className="border-t border-rule pt-1.5 pr-3 text-ink-2">{pct(r.effectivePct)} of AV</dd>
                    <dd className="border-t border-rule pt-1.5 text-right font-medium text-ink">{bdt(r.totalTax)}</dd>
                  </div>
                </dl>
              </>
            ) : (
              <p className="mt-2 text-sm text-ink-2">No tax worked out. {sentence(row.noTaxReason ?? "")}</p>
            )}
          </div>
        </div>

        <div className="mt-5 flex max-w-[72ch] flex-col gap-1.5 text-sm text-ink-2">
          <p>{consignment.valuation.rounding}</p>
          <p>
            Not included: the 10% AIT on the C&amp;F agent&rsquo;s commission (ITA 2023 s.122), and port, shipping-line
            and bank charges.
          </p>
          <p>
            Sources:{" "}
            <a href={TARIFF_URL} target="_blank" rel="noreferrer" className="text-ink underline">
              NBR operative tariff, FY2026-27
            </a>
            {VALUATION_RULES_URL ? (
              <>
                {" · "}
                <a href={VALUATION_RULES_URL} target="_blank" rel="noreferrer" className="text-ink underline">
                  Customs Valuation Rules 2000
                </a>
              </>
            ) : null}
            {" · "}
            <a href={TAX_BASES_URL} target="_blank" rel="noreferrer" className="text-ink underline">
              Tax bases, KPMG Bangladesh Tax 2026
            </a>
          </p>
        </div>
      </div>
    </details>
  );
}
