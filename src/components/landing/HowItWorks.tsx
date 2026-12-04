import { Check, FileText, X } from "lucide-react";
import type { ReactNode } from "react";
import { BoxTag } from "@/components/sad/BoxTag";
import { cx } from "@/lib/cx";
import { classificationFor, lineByNo, permitName } from "@/lib/declaration";
import { bdt, count, kg, pct, usd } from "@/lib/format";
import {
  consignment,
  dutyTable,
  dutyTotals,
  lineItems,
  permits,
  sadBoxes,
  validations,
  type PermitCheck,
} from "@/lib/sample-data";
import { STEPS, type StepSlug } from "@/lib/steps";
import { Cite, Container, SectionHeading } from "./primitives";

const line = lineItems[0];
const router = classificationFor(line.lineNo);
const led = classificationFor(3);
const ledTop = led?.candidates.find((c) => c.rank === 1);
const ledCostly = led?.candidates.find((c) => c.deltaVsConfirmedBdt > 0);
const duty = dutyTable.find((d) => d.lineNo === line.lineNo);
const item = sadBoxes.items.find((i) => i.lineNo === line.lineNo);
const general = (box: string) => sadBoxes.general.find((f) => f.box === box);
const itemBox = (box: string) => item?.boxes.find((f) => f.box === box);

/** A product fragment: square-cornered form rows on hairline rules, captioned underneath. */
function Fragment({ children, caption }: { children: ReactNode; caption?: ReactNode }) {
  return (
    <figure>
      <div className="grid gap-px overflow-hidden rounded-cell border border-rule bg-rule">{children}</div>
      {caption ? <figcaption className="mt-2.5 text-xs text-ink-2">{caption}</figcaption> : null}
    </figure>
  );
}

/** One row inside a fragment: label left, value right, box tag where the value lands in the B/E. */
function Row({ label, value, box, className }: { label: ReactNode; value: ReactNode; box?: number | string; className?: string }) {
  return (
    <div className={cx("flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 bg-card px-3 py-2 text-sm", className)}>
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

const checks = {
  pass: validations.filter((v) => v.result === "pass").length,
  warn: validations.filter((v) => v.result === "warn").length,
  fail: validations.filter((v) => v.result === "fail").length,
};

const COPY: Record<StepSlug, { body: ReactNode; fragment: ReactNode }> = {
  upload: {
    body: "Drop in the commercial invoice, packing list, bill of lading and L/C, as PDFs, scans or phone photos. Their reference numbers go straight to the boxes they belong in.",
    fragment: (
      <Fragment
        caption={
          <>
            Sample consignment <span className="whitespace-nowrap">{consignment.id}</span>, Shenzhen to Chattogram
          </>
        }
      >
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
    body: "Every invoice line becomes a declaration item, traced back to the row it came from, with weights from the packing list and freight shared across the lines.",
    fragment: (
      <Fragment caption={`Line ${line.lineNo}, from invoice page ${line.invoiceSource.page} row ${line.invoiceSource.row}`}>
        <div className="bg-form-tint/60 px-3 py-2.5 text-[13px] leading-snug font-medium tracking-[0.01em] text-ink">
          <span className="sr-only">Invoice row as printed: </span>
          {line.rawText}
        </div>
        <Row label="Description of goods" value={itemBox("31")?.value} box={31} />
        <Row label="Quantity" value={`${count(line.quantity)} ${line.unit}`} box={41} />
        <Row label="Gross weight" value={kg(line.grossKg)} box={35} />
        <Row label="Net weight" value={kg(line.netKg)} box={38} />
        <Row label="Item price, CIF" value={usd(line.cifUsd)} box={42} />
      </Fragment>
    ),
  },
  classify: {
    body: (
      <>
        The top three HS codes from the FY2026-27 tariff, each with its confidence and reason.
        <Cite id="tariff" /> You confirm the code. A line below 0.65 stops and waits for you.
      </>
    ),
    fragment: (
      <Fragment caption="Confidence values are sample numbers, not measured accuracy">
        {router?.candidates.map((c) => (
          <div key={c.code} className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 bg-card px-3 py-2.5 text-sm">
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
            <span className="flex items-center gap-2 text-xs text-ink-2">
              TTI {pct(c.ttiPct)}
              {c.rank === 1 ? <BoxTag n={33} /> : <span className="w-[22px]" />}
            </span>
          </div>
        ))}
        {ledTop && ledCostly ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 bg-card px-3 py-2.5 text-sm">
            <span className="text-ink">{lineByNo(3)?.shortName}</span>
            <span className="text-xs text-ink-2">{ledTop.confidence.toFixed(2)}</span>
            <span className="rounded-cell bg-carbon-tint px-1.5 py-0.5 text-xs font-medium text-carbon-ink">
              Needs your confirmation
            </span>
            <span className="basis-full text-xs text-ink-2">
              {ledCostly.code} would add {bdt(ledCostly.deltaVsConfirmedBdt)} in tax (TTI {pct(ledCostly.ttiPct)})
            </span>
          </div>
        ) : null}
      </Fragment>
    ),
  },
  duty: {
    body: "CD, RD, SD, VAT, AT and AIT on the assessable value: CIF plus the 1% landing charge, in taka at the exchange rate you set.",
    fragment: duty ? (
      <Fragment
        caption={`Whole consignment: ${bdt(dutyTotals.totalTax)} on an assessable value of ${bdt(dutyTotals.avBdt)}`}
      >
        <Row label={`Assessable value, ${line.shortName}`} value={bdt(duty.avBdt)} box={46} />
        <Row label={`Customs duty ${pct(duty.rates.cd)}`} value={bdt(duty.cd)} />
        <Row label={`Advance tax ${pct(duty.rates.at)}`} value={bdt(duty.at)} />
        <Row label={`Advance income tax ${pct(duty.rates.ait)}`} value={bdt(duty.ait)} />
        <Row
          label={`RD, SD and VAT at ${pct(duty.rates.rd)}`}
          value={<span className="text-ink-2">{bdt(duty.rd + duty.sd + duty.vat)}</span>}
        />
        <Row label={<span className="font-medium text-ink">Total tax</span>} value={<span className="font-medium">{bdt(duty.totalTax)}</span>} box={47} />
      </Fragment>
    ) : null,
  },
  permits: {
    body: (
      <>
        Each line is checked against the certificates, licences and permits customs will ask for on the Bangladesh
        Single Window, with the agency, the reason and where to apply.
        <Cite id="btrc" />
      </>
    ),
    fragment: (
      <Fragment caption="Apply for a missing permit on bswnbr.gov.bd before filing">
        {shownPermits.map((p) => (
          <div key={p.id} className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 bg-card px-3 py-2 text-sm">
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
        A draft in SAD box order, checked before you key it into ASYCUDA World.
        <Cite id="sad-form" /> ClearPath prepares and checks. You file.
      </>
    ),
    fragment: (
      <Fragment
        caption={`${validations.length} checks before filing: ${checks.pass} pass, ${checks.warn} to review, ${checks.fail} blocking`}
      >
        <div className="grid grid-cols-2 gap-px bg-rule sm:grid-cols-3">
          {["32", "33", "34", "41", "42", "46"].map((b) => {
            const f = itemBox(b);
            return (
              <div key={b} className="flex flex-col gap-1 bg-card px-3 py-2">
                <span className="flex items-center gap-2 text-xs text-ink-2">
                  <BoxTag n={b} />
                  <span>{b === "42" ? "Item price" : f?.label}</span>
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
    <section id="how" aria-labelledby="how-title" className="scroll-mt-14 border-y border-rule bg-card pt-20 pb-24 md:pt-28 md:pb-32">
      <Container>
        <SectionHeading
          id="how-title"
          title="Six steps from invoice to a file-ready Bill of Entry"
          lead={
            <>
              The demo runs one sample consignment, <span className="whitespace-nowrap">{consignment.id}</span>: six lines of electronics from Shenzhen to
              Chattogram. Every value carries the number of the SAD box it lands in, like this <BoxTag n={33} />.
            </>
          }
        />
        <ol className="mt-12 md:mt-16">
          {STEPS.map((s, i) => (
            <li
              key={s.slug}
              className="grid gap-5 border-t border-rule py-8 first:border-t-0 first:pt-0 md:grid-cols-12 md:gap-12 md:py-9"
            >
              <div className="md:col-span-5">
                <div className="flex items-baseline gap-3">
                  <span className="w-7 shrink-0 text-xl font-medium text-ink-2 [font-stretch:112%]">{i + 1}</span>
                  <h3 className="text-xl font-medium text-ink [font-stretch:112%]">
                    {s.label}
                    <span lang="bn" className="ml-3 text-base font-normal text-ink-2">
                      {s.labelBn}
                    </span>
                  </h3>
                </div>
                <p className="mt-3 max-w-[46ch] text-base text-ink-2 md:pl-10">{COPY[s.slug].body}</p>
              </div>
              <div className="md:col-span-7">{COPY[s.slug].fragment}</div>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  );
}
