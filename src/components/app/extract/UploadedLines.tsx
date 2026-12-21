"use client";

import { useState } from "react";
import { ChevronRight, CircleAlert, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/lib/cx";
import type { Issue, LineField } from "@/lib/api/extract";
import { lineName, type UploadedDeclaration } from "@/lib/current-declaration";
import { count, usd } from "@/lib/format";
import type { SourceRef } from "@/lib/sample-data";
import { FIELD_LABELS, lineId, LINES_ID, num, shown, text, type UploadedLine, type Value } from "@/lib/uploaded";
import { FieldNote, ValueField } from "./ValueField";

/** The packing grid's columns. The other line fields are in the line's own block. */
const PACKING: { field: LineField; heading: string; box: string }[] = [
  { field: "cartons", heading: "Packages", box: "31" },
  { field: "netKg", heading: "Net kg", box: "38" },
  { field: "grossKg", heading: "Gross kg", box: "35" },
  { field: "countryOfOrigin", heading: "Origin", box: "34" },
];
const IN_PACKING: ReadonlySet<string> = new Set(PACKING.map((c) => c.field));

type Props = {
  declaration: UploadedDeclaration;
  issues: readonly Issue[];
  selected: number | null;
  strict: boolean;
  onSelect(lineNo: number | null): void;
  onChange(lineNo: number, field: LineField, value: Value): void;
  onFocusValue(source: SourceRef | null, lineNo: number): void;
  onAdd(): void;
  onRemove(lineNo: number): void;
};

function useField({ declaration, issues, strict, onChange, onFocusValue }: Props) {
  return function field(line: UploadedLine, name: LineField) {
    const id = lineId(line.lineNo, name);
    return {
      id,
      field: name,
      cell: line.cells[name],
      issues: issues.filter((i) => i.lineNo === line.lineNo && i.field === name),
      problem: declaration.problems.find((p) => p.id === id),
      strict,
      onChange: (value: Value) => onChange(line.lineNo, name, value),
      onFocus: () => onFocusValue(line.cells[name].source, line.lineNo),
    };
  };
}

/** "1,200 PCS x 14.85", with what is missing named. */
function summary(line: UploadedLine): string {
  const { quantity, unit, unitPriceUsd } = line.cells;
  const q = num(quantity);
  return [
    q === undefined ? "Quantity missing" : `${count(q)} ${text(unit)}`.trim(),
    num(unitPriceUsd) === undefined ? null : `at ${shown("unitPriceUsd", unitPriceUsd.value)}`,
  ]
    .filter(Boolean)
    .join(" ");
}

function Line({ line, ...props }: Props & { line: UploadedLine }) {
  const { declaration, issues, selected, onSelect, onRemove } = props;
  const [removing, setRemoving] = useState(false);
  const field = useField(props);
  const open = selected === line.lineNo;
  const own = issues.filter((i) => i.lineNo === line.lineNo && !IN_PACKING.has(i.field ?? ""));
  const value = num(line.cells.lineValueUsd);
  const bodyId = `line-values-${line.lineNo}`;
  return (
    <li id={`extracted-line-${line.lineNo}`} className={cx("border-b border-rule last:border-b-0", open && "bg-form-tint/40")}>
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => onSelect(open ? null : line.lineNo)}
          className="grid min-h-11 w-full grid-cols-[24px_minmax(0,1fr)_auto_16px] items-center gap-x-2.5 px-2 py-2 text-left"
        >
          <span
            className={cx(
              "inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs leading-none",
              open ? "bg-form text-white" : "bg-raised text-ink-2",
            )}
          >
            <span className="sr-only">Line </span>
            {line.lineNo}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium text-ink">
              {text(line.cells.rawText) ? lineName(declaration, line.lineNo) : "No description"}
            </span>
            <span className="block truncate text-xs text-ink-2">{summary(line)}</span>
          </span>
          <span className="flex items-center gap-2 text-sm whitespace-nowrap text-ink tabular-nums">
            {own.length > 0 && !open ? (
              <span className="inline-flex items-center gap-1 text-xs">
                <CircleAlert className="size-4 text-carbon-ink" strokeWidth={1.5} aria-hidden="true" />
                {own.length}
                <span className="sr-only"> to check</span>
              </span>
            ) : null}
            {value === undefined ? <span className="text-ink-2">No value</span> : usd(value)}
          </span>
          <ChevronRight
            className={cx("size-4 text-ink-2 transition-transform duration-150 ease-form", open && "rotate-90")}
            strokeWidth={1.5}
            aria-hidden="true"
          />
        </button>
      </h3>
      {open ? (
        <div id={bodyId} className="flex flex-col gap-3 px-2 pt-1 pb-4 sm:pl-11">
          {own
            .filter((i) => i.field === null)
            .map((i) => (
              <FieldNote key={i.message}>{i.message}</FieldNote>
            ))}
          <ValueField {...field(line, "rawText")} box="31" />
          <div className="grid grid-cols-2 items-start gap-3 @min-[480px]:grid-cols-4">
            <ValueField {...field(line, "quantity")} box="41" />
            <ValueField {...field(line, "unit")} box="41" />
            <ValueField {...field(line, "unitPriceUsd")} label="Unit price, USD" />
            <ValueField {...field(line, "lineValueUsd")} label="Line value, USD" />
            <ValueField {...field(line, "cartonNos")} box="31" className="col-span-2" />
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {removing ? (
              <>
                <span className="text-ink">Remove line {line.lineNo}?</span>
                <Button variant="secondary" onClick={() => onRemove(line.lineNo)}>
                  Remove
                </Button>
                <Button variant="quiet" onClick={() => setRemoving(false)}>
                  Keep it
                </Button>
              </>
            ) : (
              <Button variant="quiet" className="-ml-3" onClick={() => setRemoving(true)}>
                <Trash2 aria-hidden="true" />
                Remove line
              </Button>
            )}
          </div>
        </div>
      ) : null}
    </li>
  );
}

/** The invoice's lines, one open at a time, with a way to add one the reader missed. */
export function UploadedLines(props: Props) {
  const { declaration, strict, onAdd } = props;
  const { lines } = declaration.upload;
  const problem = declaration.problems.find((p) => p.id === LINES_ID);
  return (
    <section id={LINES_ID} tabIndex={-1} aria-labelledby="lines-title" className="@container flex min-w-0 flex-col gap-2 outline-none">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="lines-title" className="text-base display-soft">
          Lines
        </h2>
        <p className="text-xs text-ink-2 tabular-nums">{lines.length}</p>
      </div>
      {lines.length > 0 ? (
        <ol className="border-y border-rule">
          {lines.map((line) => (
            <Line key={line.lineNo} line={line} {...props} />
          ))}
        </ol>
      ) : (
        <p className="border-y border-rule py-3 text-sm text-ink">No lines read. Add them by hand</p>
      )}
      {problem && (strict || problem.kind === "invalid") ? <FieldNote>{problem.message}</FieldNote> : null}
      <div>
        <Button variant="secondary" onClick={onAdd}>
          <Plus aria-hidden="true" />
          Add line
        </Button>
      </div>
    </section>
  );
}

/** Packages, weights and origin of every line in one grid, as a packing list gives them. */
export function PackingGrid(props: Props) {
  const field = useField(props);
  const { lines } = props.declaration.upload;
  if (lines.length === 0) return null;
  const columns = "grid-cols-2 @min-[520px]:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))_minmax(0,0.8fr)]";
  return (
    <section aria-labelledby="packing-title" className="@container flex flex-col gap-3">
      <div>
        <h2 id="packing-title" className="text-lg display-soft">
          Packages, weights, origin
        </h2>
        <p className="mt-0.5 text-sm text-ink-2">Needed for every line, from the packing list</p>
      </div>
      <div className="border-y border-rule">
        <div aria-hidden="true" className={cx("hidden gap-3 border-b border-rule py-2 text-xs text-ink-2 @min-[520px]:grid", columns)}>
          <span>Line</span>
          {PACKING.map((c) => (
            <span key={c.field} className={c.field === "countryOfOrigin" ? undefined : "text-right"}>
              {c.heading}
            </span>
          ))}
        </div>
        {lines.map((line) => (
          <div key={line.lineNo} role="group" aria-label={`Line ${line.lineNo}`} className={cx("grid items-start gap-x-3 gap-y-2 border-b border-rule py-2 last:border-b-0", columns)}>
            <p className="col-span-2 min-w-0 truncate text-sm leading-9 text-ink @min-[520px]:col-span-1">
              <span className="text-ink-2">{line.lineNo}</span> {lineName(props.declaration, line.lineNo)}
            </p>
            {PACKING.map((c) => (
              <div key={c.field} className="min-w-0">
                <span aria-hidden="true" className="mb-1 block text-xs text-ink-2 @min-[520px]:hidden">
                  {c.heading}
                </span>
                <ValueField
                  {...field(line, c.field)}
                  compact
                  label={c.field === "cartons" ? "Packages" : FIELD_LABELS[c.field]}
                  where={`line ${line.lineNo}`}
                />
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
