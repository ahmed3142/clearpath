import { Check, FileText, X } from "lucide-react";
import type { ReactNode } from "react";
import { BoxTag } from "@/components/sad/BoxTag";
import { cx } from "@/lib/cx";
import { classificationFor, lineByNo, permitName } from "@/lib/declaration";
import { bdt, count, pct, usd } from "@/lib/format";
import {
  consignment,
  dutyTable,
  lineItems,
  permits,
  sadBoxes,
  type PermitCheck,
} from "@/lib/sample-data";
import { STEPS, type StepSlug } from "@/lib/steps";
import { BODY_GAP, Cite, Section, SectionHeading } from "./primitives";

const line = lineItems[0];
const router = classificationFor(line.lineNo);
const led = classificationFor(3);
const ledTop = led?.candidates.find((c) => c.rank === 1);
const duty = dutyTable.find((d) => d.lineNo === line.lineNo);
const item = sadBoxes.items.find((i) => i.lineNo === line.lineNo);
const general = (box: string) => sadBoxes.general.find((f) => f.box === box);
const itemBox = (box: string) => item?.boxes.find((f) => f.box === box);

/** A product fragment: square-cornered form rows on hairline rules. */
function Fragment({ children }: { children: ReactNode }) {
  return <div className="grid gap-px overflow-hidden rounded-cell border border-rule bg-rule">{children}</div>;
}

/** One row inside a fragment: label left, value right, box tag where the value lands in the B/E. */
function Row({ label, value, box, className }: { label: ReactNode; value: ReactNode; box?: number | string; className?: string }) {
  return (
    <div className={cx("flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 bg-card px-4 py-2 text-sm", className)}>
      <span className="min-w-0 flex-[1_1_8rem] text-ink-2">{label}</span>
      <span className="ml-auto flex items-center gap-2 text-right text-ink">
        {value}
        {box !== undefined ? <BoxTag n={box} /> : null}
      </span>
    </div>
  );
}

function permitStatus(p: PermitCheck) {
  if (p.status === "missing" && p.confidence === "required")
    return (
      <span className="inline-flex items-center gap-1 font-medium text-stamp">
        <X className="size-4" strokeWidth={1.5} aria-hidden="true" />
        Missing
      </span>
    );
  if (p.status === "missing")
    return (
      <span className="rounded-cell bg-carbon-tint px-1.5 py-0.5 text-xs font-medium text-carbon-ink">
        Needs your confirmation
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1 text-ink-2">
      <Check className="size-4" strokeWidth={1.5} aria-hidden="true" />
      {p.status === "on file" ? "On file" : "Not required"}
    </span>
  );
}

const shownPermits = ["btrc-noc-router", "btrc-noc-bluetooth", "bsti-led"]
  .map((id) => permits.find((p) => p.id === id))
  .filter((p): p is PermitCheck => Boolean(p));

/** Step 6 shows money the way the rest of the page does: taka in lakh grouping, dollars with their currency. */
function boxValue(box: string, raw: string | undefined): ReactNode {
  if (box === "42") return usd(line.cifUsd);
  if (box === "46" && duty) return bdt(duty.avBdt);
  return raw;
}

const COPY: Record<StepSlug, { body: ReactNode; fragment: ReactNode }> = {
  upload: {
    body: "Invoice, packing list, B/L and L/C",
    fragment: (
      <Fragment>
        {[
          { doc: "Commercial invoice", value: consignment.invoice.number, box: 44 },
          { doc: "Packing list", value: `${count(consignment.packages.count)} ${consignment.packages.kind}`, box: 6 },
          { doc: "Bill of lading", value: general("40")?.value, box: 40 },
          { doc: "Letter of credit", value: consignment.lc.number, box: 28 },
        ].map((d) => (
          <Row
            key={d.doc}
            label={
              <span className="inline-flex items-center gap-2">
                <FileText className="size-4 text-ink-3" strokeWidth={1.5} aria-hidden="true" />
                {d.doc}
              </span>
            }
            value={d.value}
            box={d.box}
          />
        ))}
      </Fragment>
    ),
  },
  extract: {
    body: "Every line traced to its invoice row",
    fragment: (
      <Fragment>
        <div className="bg-form-tint px-4 py-3 text-sm leading-snug font-medium tracking-[0.01em] text-ink">
          <span className="sr-only">Invoice row as printed: </span>
          {line.rawText}
        </div>
        <Row label="Quantity" value={`${count(line.quantity)} ${line.unit}`} box={41} />
        <Row label="Item price, CIF" value={usd(line.cifUsd)} box={42} />
      </Fragment>
    ),
  },
  classify: {
    body: (
      <>
        Top three HS codes
        <Cite id="tariff" />. You confirm
      </>
    ),
    fragment: (
      <Fragment>
        {router?.candidates.map((c) => (
          <div key={c.code} className="grid min-h-12 grid-cols-[auto_1fr_auto] items-center gap-x-3 bg-card px-4 py-2 text-sm">
            <span className={c.rank === 1 ? "text-ink" : "text-ink-2"}>{c.code}</span>
            <span className="flex min-w-0 items-center gap-2">
              <span aria-hidden="true" className="h-1 w-16 shrink-0 overflow-hidden rounded-full bg-raised sm:w-24">
                <span
                  className={cx("block h-full", c.rank === 1 ? "bg-form" : "bg-ink-3")}
                  style={{ width: `${Math.round(c.confidence * 100)}%` }}
                />
              </span>
              <span className="text-xs text-ink-2">{c.confidence.toFixed(2)}</span>
            </span>
            {c.rank === 1 ? <BoxTag n={33} /> : <span className="w-[22px]" />}
          </div>
        ))}
        {ledTop ? (
          <div className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 bg-card px-4 py-2 text-sm">
            <span className="text-ink">{lineByNo(3)?.shortName}</span>
            <span className="text-xs text-ink-2">{ledTop.confidence.toFixed(2)}</span>
            <span className="ml-auto rounded-cell bg-carbon-tint px-1.5 py-0.5 text-xs font-medium text-carbon-ink">
              Needs your confirmation
            </span>
          </div>
        ) : null}
      </Fragment>
    ),
  },
  duty: {
    body: "All six taxes, in taka",
    fragment: duty ? (
      <Fragment>
        <Row label="Assessable value" value={bdt(duty.avBdt)} box={46} />
        <Row label={`Customs duty ${pct(duty.rates.cd)}`} value={bdt(duty.cd)} />
        <Row label={`Advance tax ${pct(duty.rates.at)}`} value={bdt(duty.at)} />
        <Row label={`Advance income tax ${pct(duty.rates.ait)}`} value={bdt(duty.ait)} />
        <Row label={<span className="font-medium text-ink">Total tax</span>} value={<span className="font-medium">{bdt(duty.totalTax)}</span>} box={47} />
      </Fragment>
    ) : null,
  },
  permits: {
    body: (
      <>
        The BSW permits customs will ask for
        <Cite id="btrc" />
      </>
    ),
    fragment: (
      <Fragment>
        {shownPermits.map((p) => (
          <div key={p.id} className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 bg-card px-4 py-2 text-sm">
            <span className="min-w-0 flex-1">
              <span className="text-ink">{permitName(p)}</span>
              <span className="block text-xs text-ink-2">
                {p.lines.map((n) => lineByNo(n)?.shortName).join(", ")}
              </span>
            </span>
            {permitStatus(p)}
          </div>
        ))}
      </Fragment>
    ),
  },
  "bill-of-entry": {
    body: (
      <>
        In SAD box order, ready for ASYCUDA World
        <Cite id="sad-form" />
      </>
    ),
    fragment: (
      <Fragment>
        <div className="grid grid-cols-1 gap-px bg-rule sm:grid-cols-3">
          {["33", "41", "46"].map((b) => {
            const f = itemBox(b);
            return (
              <div key={b} className="flex flex-col gap-1 bg-card px-4 py-2.5">
                <span className="flex items-center gap-2 text-xs text-ink-2">
                  <BoxTag n={b} />
                  <span className="truncate">{b === "42" ? "Item price" : f?.label}</span>
                </span>
                <span className="text-sm text-ink">{boxValue(b, f?.value)}</span>
              </div>
            );
          })}
        </div>
      </Fragment>
    ),
  },
};

export function HowItWorks() {
  return (
    <Section id="how" labelledBy="how-title">
      <SectionHeading
        id="how-title"
        title="Six steps from invoice to a file-ready Bill of Entry"
        lead={
          <>
            Every value carries its SAD box, like this <BoxTag n={33} />
          </>
        }
      />
      <ol className={cx(BODY_GAP, "grid gap-x-12 md:grid-cols-2")}>
        {STEPS.map((s, i) => (
          <li key={s.slug} className="flex flex-col gap-5 border-t border-rule py-8 md:py-10">
            <div>
              <h3 className="flex flex-wrap items-baseline gap-x-3 display-soft text-xl text-ink md:text-2xl">
                <span className="w-6 text-ink-3">{i + 1}</span>
                {s.label}
                <span lang="bn" className="bn text-base font-normal text-ink-3 [font-stretch:100%]">
                  {s.labelBn}
                </span>
              </h3>
              <p className="mt-1.5 text-base text-ink-2 md:pl-9">{COPY[s.slug].body}</p>
            </div>
            <div className="md:pl-9">{COPY[s.slug].fragment}</div>
          </li>
        ))}
      </ol>
    </Section>
  );
}
