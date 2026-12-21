import type { ReactNode } from "react";
import { cx } from "@/lib/cx";
import { BoxTag } from "./BoxTag";
import { Stamp } from "./Stamp";

export type SadCellState = "empty" | "filled" | "stamped" | "blocked";

type SadCellProps = {
  box: number | string;
  /** box label as printed on the SAD form */
  label: string;
  labelBn?: string;
  value?: ReactNode;
  state?: SadCellState;
  children?: ReactNode;
  className?: string;
};

// Whole-cell tint and border per state; no side stripes. Confirmed and blocked cells
// also carry a rubber-stamp mark in the header, like a clerk's stamp on the paper form.
const stateClass: Record<SadCellState, string> = {
  empty: "border-rule bg-card",
  filled: "border-rule bg-card",
  // Opaque tint: the rail draws its hairlines from the grid gap behind the cells.
  stamped: "border-form/40 bg-form-tint",
  blocked: "border-stamp/50 bg-stamp-tint",
};

const stateMark: Partial<Record<SadCellState, { text: string; tone: "form" | "stamp" }>> = {
  stamped: { text: "Confirmed", tone: "form" },
  blocked: { text: "Missing", tone: "stamp" },
};

/** One numbered cell of the Bill of Entry. Square-cornered on purpose: the form against the softer UI. */
export function SadCell({ box, label, labelBn, value, state = "filled", children, className }: SadCellProps) {
  const isEmpty = state === "empty";
  const mark = stateMark[state];
  return (
    <div
      className={cx(
        "relative flex min-w-0 flex-col gap-1 rounded-cell border px-3 pt-2 pb-2.5 transition-colors duration-150 ease-form",
        stateClass[state],
        className,
      )}
      data-state={state}
    >
      <div className="flex min-w-0 items-center gap-2">
        <BoxTag n={box} />
        <span className="truncate text-xs text-ink-2">{label}</span>
        {labelBn || mark ? (
          // One right-aligned group, so the stamp stays at the edge when the Bangla label is hidden.
          <span className="ml-auto flex shrink-0 items-center gap-3">
            {labelBn ? (
              <span lang="bn" className="bn text-xs text-ink-2">
                {labelBn}
              </span>
            ) : null}
            {mark ? <Stamp tone={mark.tone} size="sm" text={mark.text} className="shrink-0" /> : null}
          </span>
        ) : null}
      </div>
      {isEmpty ? (
        <div className="flex h-5 items-end">
          <span className="block h-px w-full border-b border-dashed border-rule-strong" aria-hidden="true" />
          <span className="sr-only">Not filled yet</span>
        </div>
      ) : (
        <div className="min-w-0 animate-box-in text-sm leading-snug font-medium break-words text-ink">{value}</div>
      )}
      {children}
    </div>
  );
}
