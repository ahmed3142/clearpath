"use client";

import { useId, useState } from "react";
import { CircleAlert } from "lucide-react";
import { BoxTag } from "@/components/sad/BoxTag";
import { cx } from "@/lib/cx";
import type { HeaderField, Issue, LineField } from "@/lib/api/extract";
import { FIELD_LABELS, isEdited, isNumberField, parseTyped, shown, type Cell, type Problem, type Value } from "@/lib/uploaded";

export const INPUT =
  "w-full min-w-0 rounded-control border bg-card px-3 text-base text-ink placeholder:text-ink-3 sm:text-sm";
export const INPUT_HEIGHT = "h-11 sm:h-9";

/** Something to look at, under the field it is about. */
export function FieldNote({ children }: { children: string }) {
  return (
    <span className="flex items-start gap-1.5 text-xs text-ink">
      <CircleAlert className="size-4 shrink-0 text-carbon-ink" strokeWidth={1.5} aria-hidden="true" />
      <span>{children}</span>
    </span>
  );
}

/** Marks a field the Bill of Entry needs and that is still empty. aria-required says it to screen readers. */
export function Needed() {
  return <span aria-hidden="true" title="Needed" className="size-1.5 shrink-0 rounded-full bg-carbon" />;
}

/**
 * "Line 2: the unit price was not read. Check the document." under the unit price field of line 2
 * says the field twice: keep "Not read. Check the document." and anything after it.
 */
const UNREAD = /^(?:Line \d+: )?the .+? was not read\. /i;
const atField = (message: string) => message.replace(UNREAD, "Not read. ");

const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

type Props = {
  id: string;
  field: HeaderField | LineField;
  cell: Cell;
  /** The SAD box the value lands in, if it does. */
  box?: string;
  label?: string;
  /** Only the label for screen readers: a column heading shows it. */
  compact?: boolean;
  /** Names the line in a compact field, for screen readers: "line 3". */
  where?: string;
  issues: readonly Issue[];
  problem?: Problem;
  /** Say what is missing even before the field was visited. */
  strict: boolean;
  onChange(value: Value): void;
  onFocus?(): void;
  className?: string;
};

/** One value of the invoice: as read, as corrected, and everything to check about it. */
export function ValueField({
  id,
  field,
  cell,
  box,
  label = capital(FIELD_LABELS[field]),
  compact,
  where,
  issues,
  problem,
  strict,
  onChange,
  onFocus,
  className,
}: Props) {
  const notesId = useId();
  // What is being typed. Committed on leaving the field or on Enter, then checked.
  const [draft, setDraft] = useState<string>();
  const [visited, setVisited] = useState(false);
  const value = draft ?? shown(field, cell.value);
  const edited = isEdited(cell);
  const empty = cell.value === null;

  function commit() {
    setVisited(true);
    if (draft === undefined) return;
    const next = parseTyped(field, draft);
    setDraft(undefined);
    if (next !== cell.value) onChange(next);
  }

  const notes = issues.map((i) => atField(i.message));
  // A missing value is already reported as not read, where the reader should have found it.
  if (problem && (problem.kind === "invalid" || ((strict || visited) && notes.length === 0))) notes.push(problem.message);

  const shared = {
    id,
    value,
    "aria-invalid": notes.length > 0 || undefined,
    "aria-required": problem !== undefined || undefined,
    "aria-describedby": notesId,
    autoComplete: "off",
    onBlur: commit,
    onFocus,
  };
  const border = notes.length > 0 ? "border-carbon-ink/60" : "border-rule-strong";

  return (
    <div className={cx("flex min-w-0 flex-col gap-1", className)}>
      <label htmlFor={id} className={compact ? "sr-only" : "flex min-h-[18px] flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-ink-2"}>
        {box && !compact ? <BoxTag n={box} /> : null}
        {label}
        {where ? <span className="sr-only">, {where}</span> : null}
        {problem?.kind === "missing" && empty && !compact ? <Needed /> : null}
      </label>
      {field === "rawText" ? (
        <textarea
          {...shared}
          rows={2}
          maxLength={500}
          className={cx(INPUT, border, "py-2")}
          onChange={(e) => setDraft(e.target.value)}
        />
      ) : (
        <input
          {...shared}
          type={field === "date" ? "date" : "text"}
          inputMode={isNumberField(field) ? "decimal" : undefined}
          className={cx(INPUT, INPUT_HEIGHT, border, isNumberField(field) && "text-right")}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
          }}
        />
      )}
      <span id={notesId} className="flex flex-col gap-1 empty:hidden">
        {notes.map((n) => (
          <FieldNote key={n}>{n}</FieldNote>
        ))}
        {edited ? (
          <span className="text-xs text-ink-2">
            {cell.read === null ? "Typed by you" : `Read as ${shown(field, cell.read)} ·`}{" "}
            {cell.read === null ? null : (
              <button
                type="button"
                onClick={() => {
                  setDraft(undefined);
                  onChange(cell.read);
                }}
                className="font-medium text-ink underline decoration-rule-strong hover:decoration-ink"
              >
                Undo
                <span className="sr-only"> the correction of {label}</span>
              </button>
            )}
          </span>
        ) : null}
      </span>
    </div>
  );
}
