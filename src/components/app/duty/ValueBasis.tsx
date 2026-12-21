import { useId, type ReactNode } from "react";
import { Equal, Plus, X } from "lucide-react";
import { BoxTag } from "@/components/sad/BoxTag";
import { bdt, fx, noteText, usd } from "@/lib/format";
import { cx } from "@/lib/cx";
import type { CurrentDeclaration } from "@/lib/current-declaration";
import { consignment } from "@/lib/sample-data";
import { text } from "@/lib/uploaded";
import { Explain } from "@/components/app/Explain";
import type { DutySums } from "./duty-rows";

type Op = "plus" | "times" | "equals" | null;

const OP_ICON = { plus: Plus, times: X, equals: Equal } as const;
const OP_NAME = { plus: "plus", times: "times", equals: "equals" } as const;

const TAG = "inline-flex h-6 items-center rounded-[4px] bg-carbon-tint px-2 text-xs font-medium text-carbon-ink";

/** One term of the sum: a row on a phone, a cell of the strip from the container's 3xl width. */
function Term({
  op,
  box,
  label,
  sub,
  value,
  total = false,
}: {
  op: Op;
  box?: number;
  label: string;
  sub?: string;
  value: ReactNode;
  total?: boolean;
}) {
  const Icon = op ? OP_ICON[op] : null;
  return (
    <li
      className={cx(
        "grid grid-cols-[16px_minmax(0,1fr)_auto] items-start gap-x-3 px-3 py-2.5",
        "@3xl:flex @3xl:flex-col @3xl:gap-1 @3xl:py-3",
        total && "bg-form-tint/50",
      )}
    >
      <span className="flex h-6 items-center text-ink-2 @3xl:hidden">
        {Icon ? <Icon className="size-4" strokeWidth={1.5} role="img" aria-label={op ? OP_NAME[op] : undefined} /> : null}
      </span>
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-1.5 text-xs text-ink-2">
          {Icon ? (
            <Icon className="hidden size-4 text-ink-3 @3xl:block" strokeWidth={1.5} aria-hidden="true" />
          ) : null}
          {box ? <BoxTag n={box} /> : null}
          {label}
        </span>
        {sub ? <span className="mt-0.5 block text-xs text-ink-3">{sub}</span> : null}
      </span>
      <span
        className={cx(
          "text-right whitespace-nowrap text-ink tabular-nums @3xl:mt-auto @3xl:pt-1 @3xl:text-left",
          total ? "text-lg font-medium" : "text-base",
        )}
      >
        {value}
      </span>
    </li>
  );
}

/** How the assessable value is built: CIF (Box 22) plus the landing charge, times the rate (Box 23). */
export function ValueBasis({
  sums,
  basis,
  declaration,
}: {
  sums: DutySums;
  basis: { invoiceValue: string; usdBdt: number };
  declaration: CurrentDeclaration;
}) {
  const titleId = useId();
  const rate = consignment.exchangeRate;
  const v = consignment.valuation;
  const upload = declaration.kind === "upload" ? declaration.upload : undefined;
  const terms = upload
    ? [text(upload.header.incoterm), text(upload.header.namedPlace)].filter(Boolean).join(" ")
    : `${consignment.invoice.incoterm} ${consignment.invoice.namedPlace}`;
  // Box 22 is the invoice's own total, so under terms such as FOB it lacks freight and insurance.
  const invoiceIsCif = Number(basis.invoiceValue.replace(/[^0-9.]/g, "")) === sums.cifUsd;
  const wholeOnce = Math.round(sums.avUsd * basis.usdBdt);
  const checkRate = upload !== undefined && upload.details.rateIsCustoms !== "yes";
  return (
    <section aria-labelledby={titleId} className="@container flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 id={titleId} className="text-lg display-soft">
          Assessable value
        </h2>
        {checkRate ? <span className={TAG}>Check rate before filing</span> : null}
      </div>
      <ol
        aria-label="How the assessable value is built"
        className="divide-y divide-rule rounded-cell border border-rule @3xl:grid @3xl:grid-cols-5 @3xl:divide-x @3xl:divide-y-0"
      >
        {sums.leftOut ? (
          // Box 22 covers every line; the value built here cannot.
          <Term op={null} label="CIF value" sub={`Leaves out ${sums.leftOut}`} value={usd(sums.cifUsd)} />
        ) : upload && !invoiceIsCif ? (
          <Term op={null} label="CIF value" sub="With freight and insurance" value={usd(sums.cifUsd)} />
        ) : (
          <Term op={null} box={22} label="Invoice value" sub={terms} value={basis.invoiceValue} />
        )}
        <Term op="plus" label="Landing charge" sub={v.landingChargeBasis} value={usd(sums.landingChargeUsd)} />
        <Term op="equals" label="In dollars" value={usd(sums.avUsd)} />
        <Term op="times" box={23} label="Exchange rate" value={fx(basis.usdBdt)} />
        <Term op="equals" box={46} label="Assessable value" value={bdt(sums.avBdt)} total />
      </ol>

      <Explain>
        <div className="flex max-w-[72ch] flex-col gap-2 text-sm text-ink-2">
          {upload && !invoiceIsCif && !sums.leftOut ? (
            <p>
              Line values with freight and insurance. The invoice is {terms}, {basis.invoiceValue} in Box 22.
            </p>
          ) : null}
          <p>
            {upload ? (
              <>
                {fx(basis.usdBdt)} is the rate you entered: {upload.details.exchangeRateSource.trim()},{" "}
                {noteText(upload.details.exchangeRateDate)}.{" "}
              </>
            ) : (
              <>
                {fx(basis.usdBdt)} is Bangladesh Bank&rsquo;s weighted average USD/BDT rate on 2 Dec 2026, not a
                published customs rate.{" "}
                <a href={rate.url} target="_blank" rel="noreferrer" className="text-ink underline">
                  Bangladesh Bank rate sheet (PDF)
                </a>
                .{" "}
              </>
            )}
            Under Customs Act 2023 s.30 the rate in force on the day the Bill of Entry is registered applies
            {checkRate || !upload ? ", so check it before you file." : ", and you marked this as that rate."}
          </p>
          <p>
            Landing charge: {v.landingChargeNote}{" "}
            {upload
              ? "Freight and insurance are spread over the lines pro rata by FOB value (our assumption)."
              : v.allocation}
          </p>
          {wholeOnce !== sums.avBdt ? (
            <p>
              Each line is converted and rounded to whole taka, then added. Converting the total once gives{" "}
              {bdt(wholeOnce)}, a {bdt(Math.abs(sums.avBdt - wholeOnce))} rounding difference.
            </p>
          ) : null}
        </div>
      </Explain>
    </section>
  );
}
