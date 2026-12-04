import { useId } from "react";
import { BoxTag } from "@/components/sad/BoxTag";
import { count, pct } from "@/lib/format";
import { cx } from "@/lib/cx";
import { TAXES, type DutyRow, type DutySums } from "./duty-rows";

const ROUTER_VAT_CODE = "8517.62.30";

const num = "px-2 py-2 text-right align-top whitespace-nowrap tabular-nums";

/**
 * The per-line duty table: the accessible source of truth behind the chart. Amounts in
 * whole taka (lakh grouping), the rate under each tax. Scrolls inside its own frame on
 * narrow screens, with the line column pinned.
 */
export function DutyTable({ rows, sums }: { rows: DutyRow[]; sums: DutySums }) {
  const captionId = useId();
  const provisional = rows.some((r) => !r.confirmed);

  return (
    <div
      role="region"
      aria-labelledby={captionId}
      tabIndex={0}
      className="overflow-x-auto rounded-cell border border-rule"
    >
      <table className="w-full min-w-[45rem] border-collapse text-[13px]">
        <caption id={captionId} className="sr-only">
          Duty per line in taka{provisional ? ", provisional until every HS code is confirmed" : ""}
        </caption>
        <thead className="bg-paper text-xs text-ink-2">
          <tr>
            <th
              scope="col"
              rowSpan={2}
              className="sticky left-0 z-[1] bg-paper px-2 py-2 text-left align-bottom font-normal"
            >
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                Line and HS code <BoxTag n={33} />
              </span>
            </th>
            <th scope="col" rowSpan={2} className="px-2 py-2 text-right align-bottom font-normal">
              <span className="inline-flex flex-col items-end gap-1">
                <BoxTag n={46} />
                Assessable value
              </span>
            </th>
            <th scope="colgroup" colSpan={TAXES.length + 1} className="border-b border-rule px-2 pt-2 pb-1.5 text-left font-normal">
              <span className="inline-flex items-center gap-1.5">
                <BoxTag n={47} /> Calculation of taxes
              </span>
            </th>
            <th scope="col" rowSpan={2} className="px-2 py-2 text-right align-bottom font-normal">
              TTI
            </th>
          </tr>
          <tr>
            {TAXES.map((t) => (
              <th key={t.key} scope="col" className="px-2 py-1.5 text-right font-normal">
                <abbr title={t.name} className="no-underline">
                  {t.label}
                </abbr>
              </th>
            ))}
            <th scope="col" className="px-2 py-1.5 text-right font-medium text-ink">
              Total tax
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const r = row.result;
            return (
              <tr key={row.line.lineNo} className={cx("border-t border-rule", !row.confirmed && "text-ink-2")}>
                <th scope="row" className="sticky left-0 z-[1] bg-card px-2 py-2 text-left align-top font-normal">
                  <span className="block font-medium whitespace-nowrap text-ink">
                    <span className="font-normal text-ink-2">{row.line.lineNo}</span> {row.line.shortName}
                  </span>
                  <span className="block text-xs whitespace-nowrap text-ink-2">{r.hsCode}</span>
                  {!row.confirmed ? (
                    <span className="mt-1 inline-flex rounded-[4px] bg-carbon-tint px-1.5 text-xs font-medium whitespace-nowrap text-carbon-ink">
                      Needs your confirmation
                    </span>
                  ) : null}
                </th>
                <td className={num}>{count(r.avBdt)}</td>
                {TAXES.map((t) => {
                  const zero = r[t.key] === 0;
                  const doubtful = t.key === "vat" && r.hsCode === ROUTER_VAT_CODE;
                  return (
                    <td key={t.key} className={num}>
                      <span className={cx("block", zero ? "text-ink-2" : "text-ink")}>{count(r[t.key])}</span>
                      <span className={cx("block text-xs", doubtful ? "font-medium text-carbon-ink" : "text-ink-2")}>
                        {pct(r.rates[t.key])}
                        {doubtful ? ", in doubt" : ""}
                      </span>
                    </td>
                  );
                })}
                <td className={cx(num, "font-medium text-ink")}>{count(r.totalTax)}</td>
                <td className={num}>{pct(r.ttiPct)}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="border-t border-rule-strong bg-paper font-medium text-ink">
            <th scope="row" className="sticky left-0 z-[1] bg-paper px-2 py-2.5 text-left whitespace-nowrap">
              Total, {rows.length} lines
              {provisional ? <span className="block text-xs font-normal text-ink-2">Provisional</span> : null}
            </th>
            <td className={num}>{count(sums.avBdt)}</td>
            {TAXES.map((t) => (
              <td key={t.key} className={num}>
                {count(sums[t.key])}
              </td>
            ))}
            <td className={num}>{count(sums.totalTax)}</td>
            <td className={num}>
              {pct(sums.effectivePct)}
              <span className="block text-xs font-normal text-ink-2">of value</span>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
