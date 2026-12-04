"use client";

import { BoxTag } from "@/components/sad/BoxTag";
import { kg, usd } from "@/lib/format";
import { lineItems, sadBoxes, type LineItem } from "@/lib/sample-data";
import { cx } from "@/lib/cx";

const n2 = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Box 31 of the line's item block, as the draft will carry it. */
function box31(line: LineItem) {
  const field = sadBoxes.items.find((i) => i.lineNo === line.lineNo)?.boxes.find((b) => b.box === "31");
  const part = (label: string) => field?.parts?.find((p) => p.label === label)?.value ?? "";
  return {
    description: field?.value ?? line.shortName,
    packages: `${part("Nber of Pkgs") || line.cartons} ${part("Pkg Code") || "CT"}`,
    marks: part("Marks and numbers"),
  };
}

export type ExtractedLinesProps = {
  selected: number | null;
  hovered: number | null;
  onSelect: (lineNo: number) => void;
  onHover: (lineNo: number | null) => void;
  /** a line's button took keyboard focus (so the page can bring it out from under the pinned invoice) */
  onFocusLine?: (lineNo: number) => void;
  /** show the plain-language box names under each tag */
  explain: boolean;
};

/**
 * One ruled entry per invoice line: the values it puts into boxes 31, 34, 38 and 42.
 * Boxes 34, 38 and 42 sit in fixed columns, box number over value, so they line up down
 * the list. When the list has the full width (560px and up) they move beside Box 31.
 */
export function ExtractedLines({ selected, hovered, onSelect, onHover, onFocusLine, explain }: ExtractedLinesProps) {
  const values = (line: LineItem) => [
    { box: 34, name: "Origin", value: line.countryOfOrigin },
    { box: 38, name: "Net weight", value: kg(line.netKg) },
    { box: 42, name: "Item price", value: usd(line.cifUsd) },
  ];
  return (
    <ol className="@container border-y border-rule">
      {lineItems.map((line) => {
        const b = box31(line);
        const isSelected = selected === line.lineNo;
        const isHovered = !isSelected && hovered === line.lineNo;
        return (
          <li
            key={line.lineNo}
            id={`extracted-line-${line.lineNo}`}
            onClick={() => onSelect(line.lineNo)}
            onMouseEnter={() => onHover(line.lineNo)}
            onMouseLeave={() => onHover(null)}
            className={cx(
              "grid cursor-pointer grid-cols-[28px_minmax(0,1fr)] gap-x-2 border-b border-rule px-2 py-3 transition-colors duration-150 ease-form last:border-b-0",
              isSelected ? "bg-form-tint/70" : isHovered ? "bg-paper" : "bg-transparent",
            )}
          >
            <button
              type="button"
              aria-pressed={isSelected}
              aria-controls={`invoice-line-${line.lineNo}`}
              aria-label={`Line ${line.lineNo}, ${line.shortName}: show it on the invoice`}
              onClick={(e) => {
                e.stopPropagation();
                onSelect(line.lineNo);
              }}
              onFocus={() => onFocusLine?.(line.lineNo)}
              className={cx(
                "inline-flex size-6 items-center justify-center rounded-full text-xs leading-none transition-colors duration-150 ease-form",
                isSelected ? "bg-form text-white" : "bg-raised text-ink-2 hover:bg-rule-strong/60 hover:text-ink",
              )}
            >
              {line.lineNo}
            </button>

            <div className="grid min-w-0 gap-y-2 @min-[560px]:grid-cols-[minmax(0,1fr)_auto] @min-[560px]:gap-x-6">
              <div className="min-w-0">
                <p className="flex items-start gap-2">
                  <BoxTag n={31} className="mt-[3px]" />
                  <span className="text-sm leading-snug font-medium text-ink">{b.description}</span>
                </p>
                <p className="mt-0.5 pl-[30px] text-xs text-ink-2">
                  {b.packages} · {b.marks}
                </p>
              </div>

              <dl className="grid grid-cols-[minmax(0,3fr)_minmax(0,4fr)_minmax(0,5fr)] gap-x-3 text-sm @min-[560px]:grid-cols-[64px_96px_124px]">
                {values(line).map((v) => (
                  <div key={v.box} className="flex min-w-0 flex-col gap-1">
                    <dt className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <BoxTag n={v.box} />
                      <span className={explain ? "text-xs leading-none text-ink-2" : "sr-only"}>{v.name}</span>
                    </dt>
                    <dd className="font-medium whitespace-nowrap text-ink">{v.value}</dd>
                  </div>
                ))}
              </dl>

              {isSelected ? (
                <ul className="space-y-1 text-xs text-ink-2 @min-[560px]:col-span-2">
                  <li>
                    As printed, invoice row {line.invoiceSource.row}:{" "}
                    <span className="text-ink [font-stretch:84%]">{line.rawText}</span>
                  </li>
                  <li>
                    Item price is the invoice FOB {n2.format(line.lineValueUsd)} plus{" "}
                    {n2.format(line.freightInsuranceUsd)} of the freight and insurance
                  </li>
                  <li>Net weight from the packing list, row {line.packingListSource.row}</li>
                </ul>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
