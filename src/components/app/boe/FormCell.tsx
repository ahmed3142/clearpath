import type { ReactNode } from "react";
import { BoxTag } from "@/components/sad/BoxTag";
import { cx } from "@/lib/cx";
import type { SadField } from "@/lib/sample-data";
import { cellLabel, valueRepeatsPart } from "./boe-model";

type FormCellProps = {
  /** SAD box number or letter, e.g. "33" or "B" */
  box: string;
  label: string;
  /** false when NBR's hardcopy prints no label and the meaning comes from a secondary source */
  printed?: boolean;
  /** a box the form marks N/A: greyed, no value */
  na?: boolean;
  id?: string;
  className?: string;
  /** plain-language note, shown when Explain terms is on */
  note?: string;
  /** carbon: the box waits for the agent's confirmation */
  tint?: "carbon";
  children?: ReactNode;
};

/**
 * One box of the printed Bill of Entry. The shared SadCell carries its own border and
 * padding for the rail; on the form the boxes share hairlines instead (each cell draws
 * its right and bottom rule, the sheet draws the top and left), so this composes BoxTag
 * directly. Square corners throughout.
 */
export function FormCell({ box, label, printed = true, na, id, className, note, tint, children }: FormCellProps) {
  return (
    <div
      id={id}
      className={cx(
        "min-w-0 scroll-mt-4 border-r border-b border-form/30 p-2 transition-[background-color] duration-300 ease-form target:bg-form-tint",
        na ? "bg-raised/70" : tint === "carbon" ? "bg-carbon-tint/50" : "bg-card",
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-1">
        <BoxTag n={box} />
        <span className={cx("min-w-0 text-[11px] leading-[18px]", printed ? "text-ink-2" : "text-ink-3")}>{label}</span>
      </div>
      {na ? <span className="sr-only">Not used</span> : null}
      {children ? <div className="mt-1 min-w-0 text-[13px] leading-5 font-medium break-words text-ink">{children}</div> : null}
      {note ? <p className="mt-2 text-[11px] leading-4 font-normal text-ink-2 print:hidden">{note}</p> : null}
    </div>
  );
}

/** The sample's names carry a "(sample)" or "(fictional)" marker; the header says once that it is sample data. */
export function unmarked(value: string): string {
  return value.replace(/\s*\((?:sample|fictional)[^)]*\)/g, "").replace(/\bSample (?=Commercial Bank)/g, "");
}

/** Sub-fields printed inside a box (BIN:, LC No, Marks and numbers…). Blank ones keep their label, as on paper. */
export function Parts({ parts }: { parts: NonNullable<SadField["parts"]> }) {
  if (parts.length === 0) return null;
  return (
    <dl className="mt-1 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-[12px] leading-5">
      {parts.map((p) => (
        <div key={p.label} className="contents">
          <dt className="font-normal text-ink-2">{p.label.replace(/:$/, "")}</dt>
          <dd className="min-w-0 font-medium break-words text-ink">
            {unmarked(p.value) || <span className="sr-only">blank</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * A SAD field from the sample data: the value as it is keyed, then its sub-fields. A value
 * that equals one sub-field is shown once, as the value; a value that only restates a
 * sub-field ("LC 108826010457") gives way to the sub-fields.
 */
export function FieldCell({
  f,
  id,
  className,
  explain,
  children,
}: {
  f: SadField;
  id?: string;
  className?: string;
  explain: boolean;
  children?: ReactNode;
}) {
  const { text, printed } = cellLabel(f);
  const na = f.label === "N/A";
  const parts = f.parts ?? [];
  const sameAsValue = parts.find((p) => p.value !== "" && p.value === f.value);
  const showValue = f.value !== "" && (sameAsValue !== undefined || !valueRepeatsPart(f));
  const shownParts = sameAsValue ? parts.filter((p) => p !== sameAsValue) : parts;
  const hasBody = showValue || shownParts.length > 0 || children;

  return (
    <FormCell
      box={f.box}
      label={text}
      printed={printed}
      na={na}
      id={id}
      className={className}
      note={explain ? f.note : undefined}
    >
      {hasBody ? (
        <>
          {showValue ? <span className="block">{unmarked(f.value)}</span> : null}
          <Parts parts={shownParts} />
          {children}
        </>
      ) : null}
    </FormCell>
  );
}
