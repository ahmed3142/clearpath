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
  /** no longer used: the header row names each box */
  explain?: boolean;
};

/** Boxes 34, 38 and 42: named once in the header row, then a value per line in fixed columns. */
const VALUES = [
  { box: 34, name: "Origin", short: "Origin", value: (line: LineItem) => line.countryOfOrigin },
  { box: 38, name: "Net weight", short: "Net kg", value: (line: LineItem) => kg(line.netKg) },
  { box: 42, name: "Item price", short: "Price", value: (line: LineItem) => usd(line.cifUsd) },
];

/** Row layout, shared by the header and each line: Box 31 over the values when narrow, beside them from 560px. */
const ROW = "grid grid-cols-[28px_minmax(0,1fr)] gap-x-2 px-2";
const BODY = "grid min-w-0 gap-y-2 @min-[560px]:grid-cols-[minmax(0,1fr)_auto] @min-[560px]:gap-x-6";
const COLS =
  "grid grid-cols-[minmax(0,3fr)_minmax(0,4fr)_minmax(0,5fr)] gap-x-3 tabular-nums @min-[560px]:grid-cols-[72px_104px_128px]";

/**
 * One ruled entry per invoice line: the values it puts into boxes 31, 34, 38 and 42. The box
 * tags sit once in the header row; the values line up under them down the list.
 */
export function ExtractedLines({ selected, hovered, onSelect, onHover, onFocusLine }: ExtractedLinesProps) {
  return (
    <div className="@container border-y border-rule">
      <div aria-hidden="true" className={cx(ROW, "border-b border-rule py-2 text-xs text-ink-2")}>
        <span />
        <div className={BODY}>
          <span className="flex items-center gap-1.5">
            <BoxTag n={31} />
            Description
          </span>
          <div className={COLS}>
            {VALUES.map((v, i) => (
              <span key={v.box} className={cx("flex items-center gap-1.5", i > 0 && "justify-end")}>
                <BoxTag n={v.box} />
                <span className="truncate">{v.short}</span>
              </span>
            ))}
          </div>
        </div>
      </div>
      <ol>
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
                ROW,
                "cursor-pointer border-b border-rule py-3 transition-colors duration-150 ease-form last:border-b-0",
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

              <div className={BODY}>
                <div className="min-w-0">
                  <p className="text-sm leading-snug font-medium text-ink">
                    <span className="sr-only">Box 31: </span>
                    {b.description}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-2">{b.packages}</p>
                </div>

                <dl className={cx(COLS, "text-sm")}>
                  {VALUES.map((v, i) => (
                    <div key={v.box} className={cx("min-w-0", i > 0 && "text-right")}>
                      <dt className="sr-only">
                        Box {v.box}, {v.name}
                      </dt>
                      <dd className="font-medium whitespace-nowrap text-ink">{v.value(line)}</dd>
                    </div>
                  ))}
                </dl>

                {isSelected ? (
                  <ul className="space-y-1 text-xs text-ink-2 tabular-nums @min-[560px]:col-span-2">
                    <li>Marks: {b.marks}</li>
                    <li>
                      Invoice row {line.invoiceSource.row}:{" "}
                      <span className="text-ink [font-stretch:84%]">{line.rawText}</span>
                    </li>
                    <li>
                      Price: FOB {n2.format(line.lineValueUsd)} + {n2.format(line.freightInsuranceUsd)} freight and
                      insurance
                    </li>
                    <li>Net weight: packing list row {line.packingListSource.row}</li>
                  </ul>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
