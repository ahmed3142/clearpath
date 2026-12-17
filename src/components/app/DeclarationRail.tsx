"use client";

import { useId, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { SadCell, type SadCellState } from "@/components/sad/SadCell";
import { Stamp } from "@/components/sad/Stamp";
import { useDemo, type DemoState } from "@/lib/demo-store";
import {
  allHsConfirmed,
  blockingPermits,
  consignmentTax,
  lineByNo,
  permitName,
  permitsToCheck,
  resolveHs,
  unconfirmedLines,
} from "@/lib/declaration";
import { bdt, count, fx, usd } from "@/lib/format";
import { useApiReadyToFile, useLiveBoe } from "@/lib/live-declaration";
import { consignment, dutyTotals, hsCandidates, lineItems, sadBoxes } from "@/lib/sample-data";
import { BOX_LABELS } from "@/lib/sad-labels";
import { stepBySlug, type StepSlug } from "@/lib/steps";
import { cx } from "@/lib/cx";

type RailBox = {
  box: number;
  label: string;
  labelBn: string;
  /** the step whose completion fills this box */
  filledBy: StepSlug;
  /** plain-language note for importers (Explain terms) */
  explain: string;
  value: (s: DemoState) => ReactNode;
  state?: (s: DemoState) => SadCellState;
};

/** "2", "2 and 6", "1, 2 and 6" */
function andList(items: Array<string | number>): string {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function Sub({ children }: { children: ReactNode }) {
  return <span className="block text-xs font-normal text-ink-2">{children}</span>;
}

/** Box 42 per item is CIF in USD (FOB plus allocated freight and insurance); the rail shows their sum. */
const totalItemPriceUsd = lineItems.reduce((n, l) => n + l.cifUsd, 0);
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
    state: (s) => (allHsConfirmed(s.hsPick) ? "stamped" : "filled"),
    value: (s) => (
      <ul className="mt-0.5 grid gap-0.5">
        {hsCandidates.map((c) => {
          const hs = resolveHs(c, s.hsPick);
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
              <span className="sr-only">{lineByNo(c.lineNo)?.shortName}</span>
            </li>
          );
        })}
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
    value: () => `${consignment.declaration.cpcA} ${consignment.declaration.cpcB}`,
  },
  {
    box: 42,
    ...BOX_LABELS[42],
    filledBy: "extract",
    explain: "The price of each item including its share of freight and insurance, added up here.",
    value: () => (
      <>
        {usd(totalItemPriceUsd)}
        <Sub>across {lineItems.length} items, CIF</Sub>
      </>
    ),
  },
  {
    box: 46,
    ...BOX_LABELS[46],
    filledBy: "duty",
    explain: "The value customs taxes: cost, insurance and freight plus a 1% landing charge, in taka.",
    value: () => (
      <>
        {bdt(dutyTotals.avBdt)}
        <Sub>across {lineItems.length} items</Sub>
      </>
    ),
  },
  {
    box: 47,
    ...BOX_LABELS[47],
    filledBy: "duty",
    explain: "All import taxes together: CD, RD, SD, VAT, AT and AIT.",
    value: (s) => {
      const { totalTax, provisional } = consignmentTax(s.hsPick);
      if (!provisional) {
        return (
          <>
            {bdt(totalTax)}
            <Sub>CD, RD, SD, VAT, AT, AIT</Sub>
          </>
        );
      }
      const pending = unconfirmedLines(s.hsPick)
        .map((l) => l.shortName)
        .join(", ");
      return (
        <>
          <span className="text-ink-2">{bdt(totalTax)}</span>
          <Sub>Provisional until you confirm the HS code for {pending}</Sub>
        </>
      );
    },
  },
];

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
  const filled = RAIL_BOXES.filter((b) => demo.done[b.filledBy]).length;
  const permits = useLiveBoe()?.permits;
  const apiReady = useApiReadyToFile();
  const blocking = blockingPermits(demo.permitAction, permits);
  const toCheck = permitsToCheck(demo.permitAction, permits);
  // Only a complete draft is stamped: every box filled, no blocking permit, every code confirmed,
  // and, when the API works the draft out, its checks agree.
  const ready =
    filled === RAIL_BOXES.length &&
    demo.done["bill-of-entry"] &&
    blocking.length === 0 &&
    allHsConfirmed(demo.hsPick) &&
    apiReady !== false;
  // On the Bill of Entry step the sheet beside the aside carries the same stamp; print it once.
  const onBoe = pathname.replace(/\/+$/, "") === stepBySlug("bill-of-entry").href.replace(/\/+$/, "");
  const showReady = ready && !(placement === "aside" && onBoe);
  // The permit check runs on the step after Duty, so from then on the draft shows its verdict.
  const showPermits = demo.done.duty || demo.done.permits;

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
      <p className="-mt-2 text-xs text-ink-2">
        {consignment.id} · {consignment.customsOffice.name}
      </p>

      {/* One form-green hairline between cells, as on the hero excerpt and the SAD sheet */}
      <div className="grid gap-px bg-form/30 p-px">
        {RAIL_BOXES.map((b) => {
          const isFilled = demo.done[b.filledBy];
          const state: SadCellState = isFilled ? (b.state?.(demo) ?? "filled") : "empty";
          return (
            <SadCell
              key={b.box}
              box={b.box}
              label={b.label}
              labelBn={b.labelBn}
              state={state}
              value={isFilled ? b.value(demo) : undefined}
              className="rounded-none! border-transparent!"
            >
              {demo.explain ? <p className="text-xs text-ink-2">{b.explain}</p> : null}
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
                    `${permitName(p)} for line${p.lines.length > 1 ? "s" : ""} ${andList(p.lines)} (${p.lines
                      .map((n) => lineByNo(n)?.shortName)
                      .filter(Boolean)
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
