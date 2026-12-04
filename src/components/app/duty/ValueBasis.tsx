import { useId, type ReactNode } from "react";
import { Equal, Info, Plus, X } from "lucide-react";
import { BoxTag } from "@/components/sad/BoxTag";
import { bdt, fx, usd } from "@/lib/format";
import { consignment } from "@/lib/sample-data";
import type { DutySums } from "./duty-rows";

type Op = "plus" | "times" | "equals" | null;

const OP_ICON = { plus: Plus, times: X, equals: Equal } as const;
const OP_NAME = { plus: "plus", times: "times", equals: "equals" } as const;

function LedgerRow({ op, box, label, sub, value }: { op: Op; box?: number; label: string; sub?: string; value: ReactNode }) {
  const Icon = op ? OP_ICON[op] : null;
  const opName = op ? OP_NAME[op] : undefined;
  return (
    <li className="grid grid-cols-[16px_minmax(0,1fr)_auto] items-start gap-x-3 px-3 py-2.5">
      <span className="flex h-5 items-center text-ink-2">
        {Icon ? <Icon className="size-4" strokeWidth={1.5} role="img" aria-label={opName} /> : null}
      </span>
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-1.5 text-sm text-ink">
          {box ? <BoxTag n={box} /> : null}
          {label}
        </span>
        {sub ? <span className="mt-0.5 block text-xs text-ink-2">{sub}</span> : null}
      </span>
      <span className="text-right text-sm font-medium whitespace-nowrap text-ink tabular-nums">{value}</span>
    </li>
  );
}

/** How the assessable value is built: CIF (Box 22) plus the landing charge, times the rate (Box 23). */
export function ValueBasis({ sums }: { sums: DutySums }) {
  const titleId = useId();
  const rate = consignment.exchangeRate;
  const v = consignment.valuation;
  const wholeOnce = Math.round(sums.avUsd * rate.usdBdt);
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3">
      <h2 id={titleId} className="text-lg display-soft">
        Assessable value basis
      </h2>
      <div className="grid gap-4 @2xl:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] @2xl:gap-6">
        <ol className="divide-y divide-rule rounded-cell border border-rule bg-card">
          <LedgerRow
            op={null}
            box={22}
            label="Invoice value"
            sub={`${consignment.invoice.incoterm} ${consignment.invoice.namedPlace}, invoice ${consignment.invoice.number}`}
            value={usd(consignment.invoice.cifTotalUsd)}
          />
          <LedgerRow op="plus" label="Landing charge" sub={`${v.landingChargeBasis}, per line`} value={usd(sums.landingChargeUsd)} />
          <LedgerRow op="equals" label="Assessable value in dollars" value={usd(sums.avUsd)} />
          <LedgerRow op="times" box={23} label="Exchange rate used" sub="Taka per US dollar" value={fx(rate.usdBdt)} />
          <LedgerRow
            op="equals"
            box={46}
            label="Assessable value"
            sub={`${consignment.id}, six items converted one by one`}
            value={bdt(sums.avBdt)}
          />
        </ol>

        <div className="flex flex-col gap-3 text-sm text-ink-2">
          <p className="flex gap-2">
            <Info className="mt-0.5 size-4 shrink-0 text-ink-3" strokeWidth={1.5} aria-hidden="true" />
            <span>
              {fx(rate.usdBdt)} is Bangladesh Bank&rsquo;s weighted average USD/BDT rate on 2 Dec 2026, not a published
              customs rate. Under Customs Act 2023 s.30 the rate in force on the day the Bill of Entry is registered
              applies, so replace it before you file.{" "}
              <a href={rate.url} target="_blank" rel="noreferrer" className="text-ink underline">
                Bangladesh Bank rate sheet (PDF)
              </a>
            </span>
          </p>
          <p className="flex gap-2">
            <Info className="mt-0.5 size-4 shrink-0 text-ink-3" strokeWidth={1.5} aria-hidden="true" />
            <span>
              Landing charge: Customs Valuation Rules 2000, rule 10(2). The wording is ambiguous; 1% of CIF is the common
              reading. Freight is spread over the lines by FOB value.
            </span>
          </p>
          {wholeOnce !== sums.avBdt ? (
            <p className="flex gap-2">
              <Info className="mt-0.5 size-4 shrink-0 text-ink-3" strokeWidth={1.5} aria-hidden="true" />
              <span>
                Each line is converted and rounded to whole taka, then added. Converting the total once gives{" "}
                {bdt(wholeOnce)}, a {bdt(Math.abs(sums.avBdt - wholeOnce))} rounding difference.
              </span>
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
