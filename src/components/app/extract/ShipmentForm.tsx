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
import { Explain } from "@/components/app/Explain";
import { FieldNote, INPUT, INPUT_HEIGHT, Needed } from "./ValueField";

export const MORE_BOXES_ID = "f-more-boxes";

/** Fields that need the width of two. */
const WIDE: ReadonlySet<DetailKey> = new Set([
  "exchangeRateSource",
  "importerAddress",
  "exporterAddress",
  "agentAddress",
  "containers",
]);

/** Shorter labels and hints for the form. The checks keep the full names in src/lib. */
const LABELS: Partial<Record<DetailKey, string>> = {
  exchangeRate: "Taka per US dollar",
  exchangeRateDate: "Date",
  exchangeRateSource: "Source",
  rateIsCustoms: "Customs rate on the day of registration",
  importerName: "Name",
  importerBin: "BIN",
  exporterName: "Name",
  exporterCountry: "Country of export",
  agentName: "Name",
  agentAin: "AIN",
  officeCode: "Office code",
  transportMode: "Transport to Bangladesh",
  blNumber: "B/L or AWB number",
  packages: "Packages",
  packageCode: "Kind of package",
  lcNumber: "Number",
  lcAmount: "Amount, USD",
  lcDate: "Date",
  importerAddress: "Importer",
  exporterAddress: "Exporter",
  agentAddress: "C&F agent",
  vessel: "Vessel, voyage or flight",
  grossKg: "B/L gross weight, kg",
  cpc: "Procedure code (CPC)",
};
const HINTS: Partial<Record<DetailKey, string>> = {
  officeCode: "3 digits, such as 301",
  exporterCountry: "Two letters, such as CN",
  flag: "Two letters",
  containers: "Comma-separated",
};
/** Hints that only explain a term: shown while "Explain terms" is on. */
const EXPLAIN_HINTS: ReadonlySet<DetailKey> = new Set(["exchangeRateSource", "agentAin", "agentReference", "portOfEntry", "cpc"]);

type FieldProps = { name: DetailKey; details: Details; strict: boolean; onChange(key: DetailKey, value: string): void };

function DetailInput({ name, details, strict, onChange }: FieldProps) {
  const full = DETAIL_FIELDS[name];
  const f = { ...full, label: LABELS[name] ?? full.label, hint: HINTS[name] ?? full.hint };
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
        {problem?.kind === "missing" ? <Needed /> : null}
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
        {f.hint ? (
          EXPLAIN_HINTS.has(name) ? (
            <Explain>
              <span className="text-xs text-ink-2">{f.hint}</span>
            </Explain>
          ) : (
            <span className="text-xs text-ink-2">{f.hint}</span>
          )
        ) : null}
      </span>
    </div>
  );
}

function Group({ group, ...field }: { group: DetailGroup } & Omit<FieldProps, "name">) {
  return (
    <fieldset className="@container min-w-0 border-t border-rule pt-3">
      <legend className="float-left mb-3 w-full text-base font-medium text-ink">{group.title}</legend>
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
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
        <div>
          <h2 id="shipment-title" className="text-lg display-soft">
            Shipment details
          </h2>
          <p className="mt-0.5 text-sm text-ink-2">From the B/L, L/C and your records</p>
        </div>
        <p aria-hidden="true" className="flex items-center gap-1.5 text-xs text-ink-2">
          <Needed />
          Needed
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
          More boxes
          <span className="hidden font-normal text-ink-2 sm:inline">L/C, addresses, transport</span>
          <span className="ml-auto text-xs font-normal text-ink-2 tabular-nums">
            Optional{filled > 0 ? ` · ${filled} filled` : ""}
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
