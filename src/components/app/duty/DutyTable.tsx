import { useId } from "react";
import { BoxTag } from "@/components/sad/BoxTag";
import { count, pct } from "@/lib/format";
import { cx } from "@/lib/cx";
import { sentence } from "@/components/app/boe/boe-model";
import { Explain } from "@/components/app/Explain";
import { TAXES, type DutyRow, type DutySums } from "./duty-rows";

const num = "px-2 py-2 text-right align-top whitespace-nowrap tabular-nums";

/**
 * The per-line duty table: the accessible source of truth behind the chart. Amounts in
 * whole taka (lakh grouping), the rate under each tax. Scrolls inside its own frame on
 * narrow screens, with the line column pinned.
 */
export function DutyTable({ rows, sums, selected }: { rows: DutyRow[]; sums: DutySums; selected?: number }) {
  const captionId = useId();
  const { provisional, leftOut } = sums;

  return (
    <div
      role="region"
      aria-labelledby={captionId}
      tabIndex={0}
      className="relative overflow-x-auto rounded-cell border border-rule"
    >
      <table className="w-full min-w-[48rem] border-collapse text-sm">
        <caption id={captionId} className="sr-only">
          Duty per line in taka{provisional ? ", provisional" : ""}
          {leftOut ? `, total leaves out ${leftOut}` : ""}
        </caption>
        <thead className="bg-paper text-xs text-ink-2">
          <tr>
            <th
              scope="col"
              rowSpan={2}
              className="sticky left-0 z-[1] bg-paper px-2 py-2 text-left align-bottom font-normal"
            >
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                Line, HS code <BoxTag n={33} />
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
            // The line selected in the chart above reads the same here.
            const isSelected = row.line.lineNo === selected;
            return (
              <tr
                key={row.line.lineNo}
                aria-current={isSelected ? "true" : undefined}
                className={cx(
                  "border-t border-rule transition-colors duration-150 ease-form",
                  !row.confirmed && "text-ink-2",
                  isSelected && "bg-form-tint/60",
                )}
              >
                <th
                  scope="row"
                  className={cx(
                    "sticky left-0 z-[1] px-2 py-2 text-left align-top font-normal",
                    isSelected ? "bg-[color-mix(in_srgb,var(--color-form-tint)_60%,var(--color-card))]" : "bg-card",
                  )}
                >
                  <span className="block font-medium whitespace-nowrap text-ink">
                    <span className="font-normal text-ink-2">{row.line.lineNo}</span> {row.line.shortName}
                  </span>
                  <span className="block text-xs whitespace-nowrap text-ink-2">{row.hsCode ?? "No HS code"}</span>
                  {!row.confirmed ? (
                    <span className="mt-1 inline-block rounded-[4px] bg-carbon-tint px-1.5 py-px text-xs leading-snug font-medium whitespace-nowrap text-carbon-ink">
                      Needs confirmation
                    </span>
                  ) : null}
                </th>
                {r ? (
                  <>
                    <td className={num}>{count(r.avBdt)}</td>
                    {TAXES.map((t) => {
                      const zero = r[t.key] === 0;
                      const doubtful = t.key === "vat" && row.vatInDoubt;
                      return (
                        <td key={t.key} className={num}>
                          <span className={cx("block", zero ? "text-ink-3" : "text-ink")}>{count(r[t.key])}</span>
                          {doubtful ? (
                            <span className="block text-xs font-medium text-carbon-ink">
                              <Explain>{pct(r.rates[t.key])}, </Explain>in doubt
                            </span>
                          ) : (
                            <Explain>
                              <span className="block text-xs text-ink-2">{pct(r.rates[t.key])}</span>
                            </Explain>
                          )}
                        </td>
                      );
                    })}
                    <td className={cx(num, "font-medium text-ink")}>{count(r.totalTax)}</td>
                    <td className={num}>{pct(r.ttiPct)}</td>
                  </>
                ) : (
                  <td colSpan={TAXES.length + 3} className="px-2 py-2 align-top text-ink">
                    No tax worked out. {sentence(row.noTaxReason ?? "")}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="border-t border-rule-strong bg-paper font-medium text-ink">
            <th scope="row" className="sticky left-0 z-[1] bg-paper px-2 py-2.5 text-left whitespace-nowrap">
              Total
              {leftOut ? <span className="block text-xs font-normal text-ink-2">Leaves out {leftOut}</span> : null}
              {provisional ? <span className="block text-xs font-normal text-ink-2">Provisional</span> : null}
            </th>
            {sums.taxedLines > 0 ? (
              <>
                <td className={num}>{count(sums.avBdt)}</td>
                {TAXES.map((t) => (
                  <td key={t.key} className={num}>
                    {count(sums[t.key])}
                  </td>
                ))}
                <td className={num}>{count(sums.totalTax)}</td>
                <td className={num}>{pct(sums.effectivePct)}</td>
              </>
            ) : (
              <td colSpan={TAXES.length + 3} className="px-2 py-2.5 font-normal">
                Not worked out
              </td>
            )}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
