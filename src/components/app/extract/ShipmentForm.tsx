"use client";

import { useId, useState } from "react";
import { ChevronRight } from "lucide-react";
import { BoxTag } from "@/components/sad/BoxTag";
import { cx } from "@/lib/cx";
import {
  DETAIL_FIELDS,
  DETAIL_GROUPS,
  detailProblem,
  OPTIONAL_GROUPS,
  type DetailGroup,
  type DetailKey,
  type Details,
} from "@/lib/shipment-details";
import { detailId } from "@/lib/uploaded";
import { FieldNote, INPUT, INPUT_HEIGHT } from "./ValueField";

export const MORE_BOXES_ID = "f-more-boxes";

/** Fields that need the width of two. */
const WIDE: ReadonlySet<DetailKey> = new Set([
  "exchangeRateSource",
  "importerAddress",
  "exporterAddress",
  "agentAddress",
  "containers",
]);

type FieldProps = { name: DetailKey; details: Details; strict: boolean; onChange(key: DetailKey, value: string): void };

function DetailInput({ name, details, strict, onChange }: FieldProps) {
  const f = DETAIL_FIELDS[name];
  const id = detailId(name);
  const notesId = useId();
  const [draft, setDraft] = useState<string>();
  const [visited, setVisited] = useState(false);
  const problem = detailProblem(name, details);
  const note = problem && (problem.kind === "invalid" || strict || visited) ? problem.message : undefined;

  function commit(value = draft) {
    setVisited(true);
    setDraft(undefined);
    if (value !== undefined && value.trim() !== details[name]) onChange(name, value.trim());
  }

  if (f.input === "checkbox") {
    return (
      <label className="col-span-full flex min-h-11 items-start gap-2.5 text-sm text-ink sm:min-h-0">
        <input
          id={id}
          type="checkbox"
          className="mt-0.5 size-4 shrink-0"
          checked={details[name] === "yes"}
          onChange={(e) => onChange(name, e.target.checked ? "yes" : "")}
        />
        {f.label}
      </label>
    );
  }

  const shared = {
    id,
    "aria-invalid": note !== undefined || undefined,
    "aria-required": f.needed !== undefined || undefined,
    "aria-describedby": notesId,
    className: cx(INPUT, INPUT_HEIGHT, note ? "border-carbon-ink/60" : "border-rule-strong"),
  };
  return (
    <div className={cx("flex min-w-0 flex-col gap-1", WIDE.has(name) && "@md:col-span-2")}>
      <label htmlFor={id} className="flex min-h-[18px] flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-ink-2">
        {f.box ? <BoxTag n={f.box} /> : null}
        {f.label}
        {problem?.kind === "missing" ? <span className="text-ink-3">needed</span> : null}
      </label>
      {f.options ? (
        <select {...shared} value={details[name]} onChange={(e) => commit(e.target.value)} onBlur={() => setVisited(true)}>
          <option value="">Choose</option>
          {f.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ) : (
        <input
          {...shared}
          type={f.input === "date" ? "date" : "text"}
          inputMode={f.input === "decimal" || f.input === "numeric" ? f.input : undefined}
          // These are the importer's and the agent's numbers, not this person's own address book.
          autoComplete="off"
          value={draft ?? details[name]}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => commit()}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
          }}
        />
      )}
      <span id={notesId} className="flex flex-col gap-1 empty:hidden">
        {note ? <FieldNote>{note}</FieldNote> : null}
        {f.hint ? <span className="text-xs leading-4 text-ink-2">{f.hint}</span> : null}
      </span>
    </div>
  );
}

function Group({ group, ...field }: { group: DetailGroup } & Omit<FieldProps, "name">) {
  return (
    <fieldset className="@container min-w-0 border-t border-rule pt-3">
      <legend className="float-left mb-2 w-full text-sm font-medium text-ink">{group.title}</legend>
      <div className="clear-both grid items-start gap-x-4 gap-y-3 @md:grid-cols-2 @3xl:grid-cols-4">
        {group.keys.map((name) => (
          <DetailInput key={name} name={name} {...field} />
        ))}
      </div>
    </fieldset>
  );
}

/** What the Bill of Entry needs and the invoice does not say. Nothing is filled in beforehand. */
export function ShipmentForm(props: Omit<FieldProps, "name">) {
  const { details } = props;
  const optional = OPTIONAL_GROUPS.flatMap((g) => g.keys);
  const filled = optional.filter((k) => details[k].trim() !== "").length;
  return (
    <section aria-labelledby="shipment-title" className="flex flex-col gap-4">
      <div>
        <h2 id="shipment-title" className="text-lg display-soft">
          Shipment details
        </h2>
        <p className="mt-1 max-w-[64ch] text-sm text-ink-2">
          ClearPath does not read these, and the Bill of Entry needs them. Take them from the B/L, the L/C and your own
          records.
        </p>
      </div>
      {DETAIL_GROUPS.map((g) => (
        <Group key={g.title} group={g} {...props} />
      ))}
      <details id={MORE_BOXES_ID} className="group border-y border-rule">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-medium text-ink [&::-webkit-details-marker]:hidden">
          <ChevronRight
            className="size-4 shrink-0 text-ink-2 transition-transform duration-150 ease-form group-open:rotate-90"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          More boxes: L/C, addresses, vessel, manifest, containers
          <span className="ml-auto text-xs font-normal text-ink-2">
            Optional{filled > 0 ? `, ${filled} filled` : ". Left blank, they stay blank"}
          </span>
        </summary>
        <div className="flex flex-col gap-4 pt-1 pb-4">
          {OPTIONAL_GROUPS.map((g) => (
            <Group key={g.title} group={g} {...props} />
          ))}
        </div>
      </details>
    </section>
  );
}
