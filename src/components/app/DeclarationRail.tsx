"use client";

import { useId, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { SadCell, type SadCellState } from "@/components/sad/SadCell";
import { Stamp } from "@/components/sad/Stamp";
import { doneSteps, lineName, permitsOf, type CurrentDeclaration } from "@/lib/current-declaration";
import { useDemo, type DemoApi } from "@/lib/demo-store";
import {
  allHsConfirmed,
  blockingPermits,
  permitName,
  permitsToCheck,
  resolveHs,
} from "@/lib/declaration";
import { bdt, count, fx, usd } from "@/lib/format";
import { countOf, dutyRows, dutySums } from "@/components/app/duty/duty-rows";
import { goodsOf } from "@/components/app/permits/permit-view";
import type { LiveBoe } from "@/lib/api/boe";
import { useApiReadyToFile, useLiveBoe, useLiveDeclaration } from "@/lib/live-declaration";
import { consignment, lineItems, sadBoxes } from "@/lib/sample-data";
import { uploadedValue } from "./rail-values";
import { BOX_LABELS } from "@/lib/sad-labels";
import { stepBySlug, type StepSlug } from "@/lib/steps";
import { cx } from "@/lib/cx";

/** The API's answer, if there is one, and whether a newer one is on its way. */
export type RailAnswer = { boe?: LiveBoe; working: boolean };

export type RailBox = {
  box: number;
  label: string;
  labelBn: string;
  /** the step whose completion fills this box */
  filledBy: StepSlug;
  /** plain-language note for importers (Explain terms) */
  explain: string;
  /** The same, where explain speaks of the sample. */
  explainUploaded?: string;
  /** The sample's value, or for boxes 33, 42, 46 and 47 whichever declaration is on screen. */
  value: (s: DemoApi, answer: RailAnswer) => ReactNode;
  state?: (s: DemoApi) => SadCellState;
};

/** "2", "2 and 6", "1, 2 and 6" */
function andList(items: Array<string | number>): string {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

export function Sub({ children }: { children: ReactNode }) {
  return <span className="block text-xs font-normal text-ink-2">{children}</span>;
}

/** An uploaded invoice may have hundreds of lines; the rail lists the first. */
const CODES_SHOWN = 12;

const WORKING = "Being worked out by the ClearPath API…";

const countryOfExport = sadBoxes.general.find((f) => f.box === "15")?.value ?? consignment.exporter.country;

/** Boxes shown in the rail, in SAD order. Box labels as printed on NBR's ASYCUDA World form. */
export const RAIL_BOXES: RailBox[] = [
  {
    box: 1,
    ...BOX_LABELS[1],
    filledBy: "upload",
    explain: "The type of declaration. IM 4 means a commercial import for home use.",
    value: () => (
      <>
        {consignment.declaration.type}
        <Sub>{consignment.declaration.typeMeaning}</Sub>
      </>
    ),
  },
  {
    box: 2,
    ...BOX_LABELS[2],
    filledBy: "upload",
    explain: "The supplier who sold and shipped the goods.",
    value: () => consignment.exporter.name,
  },
  {
    box: 8,
    ...BOX_LABELS[8],
    filledBy: "upload",
    explain: "The importer in Bangladesh, with its VAT Business Identification Number (BIN).",
    value: () => (
      <>
        {consignment.importer.name}
        <Sub>BIN {consignment.importer.bin}</Sub>
      </>
    ),
  },
  {
    box: 14,
    ...BOX_LABELS[14],
    filledBy: "upload",
    explain: "The licensed C&F agent filing the declaration, with their Agent Identification Number (AIN).",
    value: () => (
      <>
        {consignment.cfAgent.name}
        <Sub>AIN {consignment.cfAgent.ain}</Sub>
      </>
    ),
  },
  {
    box: 15,
    ...BOX_LABELS[15],
    filledBy: "upload",
    explain: "Where the goods were shipped from.",
    value: () => `${countryOfExport} (${consignment.exporter.country})`,
  },
  {
    box: 22,
    ...BOX_LABELS[22],
    filledBy: "upload",
    explain: "The invoice total in the invoice currency.",
    value: () => (
      <>
        {usd(consignment.invoice.cifTotalUsd)}
        <Sub>
          {consignment.invoice.incoterm} {consignment.invoice.namedPlace}
        </Sub>
      </>
    ),
  },
  {
    box: 23,
    ...BOX_LABELS[23],
    filledBy: "upload",
    explain: "Taka per US dollar used to value the goods. Illustrative rate in this sample.",
    explainUploaded: "Taka per US dollar used to value the goods: the rate you entered.",
    value: () => (
      <>
        {fx(consignment.exchangeRate.usdBdt)}
        <Sub>Illustrative, not the customs rate for the filing date</Sub>
      </>
    ),
  },
  {
    box: 31,
    ...BOX_LABELS[31],
    filledBy: "extract",
    explain: "What is in the shipment and how it is packed, one item block per invoice line.",
    value: () => (
      <>
        {lineItems.length} items, {count(consignment.packages.count)} {consignment.packages.kind}
        <Sub>{lineItems.map((l) => l.shortName).join(" · ")}</Sub>
      </>
    ),
  },
  {
    box: 33,
    ...BOX_LABELS[33],
    filledBy: "classify",
    explain: "The 8-digit customs code for each item. It decides the duty rate and which permits apply.",
    state: (s) => (allHsConfirmed(s.hsPick, s.declaration.classifications) ? "stamped" : "filled"),
    value: (s) => (
      <ul className="mt-0.5 grid gap-0.5">
        {s.declaration.classifications.slice(0, CODES_SHOWN).map((c) => {
          const hs = resolveHs(c, s.hsPick, s.hsInfo);
          return (
            <li key={c.lineNo} className="flex items-baseline gap-2 text-[13px]">
              <span className="w-4 shrink-0 text-xs text-ink-2">{c.lineNo}</span>
              {hs.confirmed ? (
                <span>{hs.code}</span>
              ) : (
                <span className="rounded-cell bg-carbon-tint px-1 text-xs font-medium text-carbon-ink">
                  Needs your confirmation
                </span>
              )}
              <span className="sr-only">{lineName(s.declaration, c.lineNo)}</span>
            </li>
          );
        })}
        {s.declaration.classifications.length > CODES_SHOWN ? (
          <li className="text-xs text-ink-2">and {s.declaration.classifications.length - CODES_SHOWN} more lines</li>
        ) : null}
      </ul>
    ),
  },
  {
    box: 37,
    ...BOX_LABELS[37],
    // Consignment-level data, so it fills with the other extracted values (controller ruling).
    filledBy: "extract",
    explain:
      "Customs procedure code. 4000 000 is read as home use with no previous procedure and no national code; this sample has not verified that reading.",
    explainUploaded: "Customs procedure code, as you entered it. ClearPath does not check it.",
    value: () => `${consignment.declaration.cpcA} ${consignment.declaration.cpcB}`,
  },
  {
    box: 42,
    ...BOX_LABELS[42],
    filledBy: "extract",
    explain: "The price of each item including its share of freight and insurance, added up here.",
    // Counts the lines the Duty step counts, so the two never disagree.
    value: (s, { boe }) => {
      const rows = dutyRows(s.declaration, s.hsPick, boe, s.hsInfo);
      const sums = dutySums(rows);
      if (sums.taxedLines === 0) return "Not worked out";
      return (
        <>
          {usd(sums.cifUsd)}
          <Sub>across {countOf(sums, rows, "items")}, CIF</Sub>
          {sums.leftOut ? <Sub>Leaves out {sums.leftOut}, with no tax worked out</Sub> : null}
        </>
      );
    },
  },
  {
    box: 46,
    ...BOX_LABELS[46],
    filledBy: "duty",
    explain: "The value customs taxes: cost, insurance and freight plus a 1% landing charge, in taka.",
    value: (s, { boe, working }) => {
      const rows = dutyRows(s.declaration, s.hsPick, boe, s.hsInfo);
      const sums = dutySums(rows);
      if (sums.taxedLines === 0) return "Not worked out";
      return (
        <>
          <span className={working ? "text-ink-2" : undefined}>{bdt(sums.avBdt)}</span>
          <Sub>{working ? WORKING : `across ${countOf(sums, rows, "items")}`}</Sub>
        </>
      );
    },
  },
  {
    box: 47,
    ...BOX_LABELS[47],
    filledBy: "duty",
    explain: "All import taxes together: CD, RD, SD, VAT, AT and AIT.",
    value: (s, { boe, working }) => {
      const rows = dutyRows(s.declaration, s.hsPick, boe, s.hsInfo);
      const sums = dutySums(rows);
      if (sums.taxedLines === 0) return "Not worked out";
      const pending = rows.filter((r) => r.result && !r.confirmed).map((r) => r.line.shortName);
      const settled = !working && !sums.provisional && !sums.leftOut;
      return (
        <>
          <span className={settled ? undefined : "text-ink-2"}>{bdt(sums.totalTax)}</span>
          {working ? <Sub>{WORKING}</Sub> : null}
          {settled ? <Sub>CD, RD, SD, VAT, AT, AIT</Sub> : null}
          {!working && sums.leftOut ? <Sub>Leaves out {sums.leftOut}, with no tax worked out</Sub> : null}
          {!working && sums.provisional ? (
            <Sub>Provisional until you confirm the HS code for {pending.join(", ")}</Sub>
          ) : null}
        </>
      );
    },
  },
];

/**
 * What a box holds now, or undefined while it is empty. The sample's boxes fill step by step;
 * an uploaded declaration's hold whatever was read, entered or worked out so far.
 */
function boxValue(b: RailBox, demo: DemoApi, answer: RailAnswer): ReactNode | undefined {
  if (demo.declaration.kind === "sample") return demo.done[b.filledBy] ? b.value(demo, answer) : undefined;
  const { done } = demo;
  const walked = doneSteps(demo.declaration, done);
  if (b.box === 33) {
    return done.extract || Object.keys(demo.hsPick).length > 0 ? b.value(demo, answer) : undefined;
  }
  if (b.box === 42) return answer.boe ? b.value(demo, answer) : undefined;
  if (b.box === 46 || b.box === 47) return walked.duty && answer.boe ? b.value(demo, answer) : undefined;
  return uploadedValue(b.box, demo.declaration.upload, answer.boe);
}

/** How many of the rail's boxes hold a value. */
export function useFilledBoxes(): number {
  const demo = useDemo();
  const boe = useLiveBoe();
  return RAIL_BOXES.filter((b) => boxValue(b, demo, { boe, working: false }) !== undefined).length;
}

/** "CP-2611-0412 · Customs House, Chattogram"; nothing until there is a declaration. */
function heading(declaration: CurrentDeclaration, started: boolean): string | undefined {
  if (declaration.kind === "sample") return started ? `${declaration.id} · ${consignment.customsOffice.name}` : undefined;
  const office = declaration.upload.details.officeCode.trim();
  return office ? `${declaration.id} · Customs office ${office}` : declaration.id;
}

/**
 * Live Bill of Entry draft: boxes fill as each step completes. Rendered twice: in the aside
 * from lg ("aside") and in the bottom sheet below lg ("drawer").
 */
export function DeclarationRail({ className, placement = "aside" }: { className?: string; placement?: "aside" | "drawer" }) {
  const demo = useDemo();
  const pathname = usePathname() ?? "";
  // The rail renders twice (aside and drawer), so its ids must be unique per instance.
  const titleId = useId();
  const countId = useId();
  const { declaration } = demo;
  const uploaded = declaration.kind === "upload";
  const done = doneSteps(declaration, demo.done);
  const filled = useFilledBoxes();
  const boe = useLiveBoe();
  const working = useLiveDeclaration().status === "loading";
  const permits = permitsOf(declaration, boe);
  const apiReady = useApiReadyToFile();
  const blocking = blockingPermits(demo.permitAction, permits);
  const toCheck = permitsToCheck(demo.permitAction, permits);
  // Only a complete draft is stamped: every box filled, no blocking permit, every code confirmed,
  // and, when the API works the draft out, its checks agree. An uploaded declaration may leave
  // optional boxes empty; the API's checks decide.
  const ready =
    (uploaded || filled === RAIL_BOXES.length) &&
    done["bill-of-entry"] &&
    blocking.length === 0 &&
    allHsConfirmed(demo.hsPick, declaration.classifications) &&
    apiReady !== false;
  // On the Bill of Entry step the sheet beside the aside carries the same stamp; print it once.
  const onBoe = pathname.replace(/\/+$/, "") === stepBySlug("bill-of-entry").href.replace(/\/+$/, "");
  const showReady = ready && !(placement === "aside" && onBoe);
  // The permit check runs on the step after Duty, so from then on the draft shows its verdict.
  const showPermits = (done.duty || done.permits) && (!uploaded || boe !== undefined);
  const title = heading(declaration, demo.done.upload);

  return (
    <section aria-labelledby={titleId} aria-describedby={countId} className={cx("flex flex-col gap-3", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={titleId} className="text-base display-soft">
          Bill of Entry draft
        </h2>
        <p id={countId} className="text-xs text-ink-2" aria-live="polite">
          {filled} of {RAIL_BOXES.length} boxes filled
        </p>
      </div>
      {title ? <p className="-mt-2 text-xs break-words text-ink-2">{title}</p> : null}

      {/* One form-green hairline between cells, as on the hero excerpt and the SAD sheet */}
      <div className="grid gap-px bg-form/30 p-px">
        {RAIL_BOXES.map((b) => {
          const value = boxValue(b, demo, { boe, working });
          const state: SadCellState = value === undefined ? "empty" : (b.state?.(demo) ?? "filled");
          return (
            <SadCell
              key={b.box}
              box={b.box}
              label={b.label}
              labelBn={b.labelBn}
              state={state}
              value={value}
              className="rounded-none! border-transparent!"
            >
              {demo.explain ? (
                <p className="text-xs text-ink-2">{(uploaded && b.explainUploaded) || b.explain}</p>
              ) : null}
            </SadCell>
          );
        })}
      </div>

      {showPermits ? (
        <div
          className={cx(
            "border px-3 py-2.5",
            blocking.length > 0 ? "border-stamp/40 bg-stamp-tint" : "border-form/30 bg-card",
          )}
        >
          <p className="text-xs text-ink-2">BSW permits</p>
          {blocking.length > 0 ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <Stamp tone="stamp" text={`${permitName(blocking[0])} missing`} />
              <span className="text-xs text-ink">The Bill of Entry will stall until it is on file</span>
            </div>
          ) : (
            <p className="mt-1 text-sm font-medium">No permit blocks the Bill of Entry</p>
          )}
          {toCheck.length > 0 ? (
            <p className="mt-1.5 text-xs text-ink-2">
              Also check:{" "}
              {toCheck
                .map(
                  (p) =>
                    // Item names as printed (no lowercasing: "Bluetooth", "LED", "Wi-Fi" are names).
                    uploaded
                      ? `${permitName(p)} for ${goodsOf(declaration, p)}`
                      : `${permitName(p)} for line${p.lines.length > 1 ? "s" : ""} ${andList(p.lines)} (${p.lines
                          .map((n) => lineName(declaration, n))
                          .join(", ")})`,
                )
                .join("; ")}
            </p>
          ) : null}
        </div>
      ) : null}

      {showReady ? (
        <div className="flex justify-center py-2">
          <Stamp tone="form" size="lg" text="Ready to file" />
        </div>
      ) : null}
    </section>
  );
}
