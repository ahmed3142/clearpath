"use client";

import Link from "next/link";
import { createContext, useContext, type ReactNode } from "react";
import { Stamp } from "@/components/sad/Stamp";
import { cx } from "@/lib/cx";
import { pct } from "@/lib/format";
import type { CurrentDeclaration } from "@/lib/current-declaration";
import { consignment, type SadDraft } from "@/lib/sample-data";
import {
  boxAnchor,
  declarationTotal,
  generalField,
  sadAmount,
  sentence,
  untaxedLines,
  type ItemView,
} from "./boe-model";
import { FieldCell, FormCell } from "./FormCell";

type SheetProps = {
  /** The boxes: the API's draft, or the sample one. */
  draft: SadDraft;
  declaration: CurrentDeclaration;
  /** True when the draft and Box 47 come from the ClearPath API. */
  live: boolean;
  items: ItemView[];
  ready: boolean;
  explain: boolean;
  /** The missing permit that stalls the Bill of Entry, stamped on the sheet until it is received. */
  permitBlock?: string;
};

/** Left or right half of a band. Nested grids tile exactly, so the hairlines meet. */
function Half({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("col-span-6 grid grid-cols-6", className)}>{children}</div>;
}

const DraftContext = createContext<SadDraft | null>(null);

function G({ box, className, explain }: { box: string; className?: string; explain: boolean }) {
  const draft = useContext(DraftContext);
  if (!draft) throw new Error("G must be rendered inside SadSheet");
  return <FieldCell f={generalField(box, draft)} id={boxAnchor(box)} className={className} explain={explain} />;
}

function HeaderField({ label, value, placeholder }: { label: string; value: string; placeholder?: string }) {
  return (
    <div className="min-w-0 border-r border-b border-form/30 px-2 py-1.5">
      <dt className="text-[11px] leading-4 text-ink-2">{label}</dt>
      <dd className="text-[13px] leading-5 font-medium text-ink">
        {value || <span className="text-[11px] font-normal text-ink-3">{placeholder}</span>}
      </dd>
    </div>
  );
}

function TaxTable({ v }: { v: ItemView }) {
  return (
    <table className="mt-1 w-full border-collapse text-[12px] leading-5">
      <caption className="sr-only">
        Box 47, calculation of taxes for item {v.item.itemNo}, amounts in taka
      </caption>
      <thead>
        <tr className="text-left text-ink-2">
          <th scope="col" className="w-[16%] py-0.5 pr-1.5 font-normal">
            Type
          </th>
          <th scope="col" className="py-0.5 pr-1.5 text-right font-normal">
            Tax base
          </th>
          <th scope="col" className="w-[14%] py-0.5 pr-1.5 text-right font-normal">
            Rate
          </th>
          <th scope="col" className="py-0.5 pr-1.5 text-right font-normal">
            Amount
          </th>
          <th scope="col" className="w-[10%] py-0.5 font-normal">
            MP
          </th>
        </tr>
      </thead>
      <tbody>
        {v.taxes.map((t) => (
          <tr key={t.type} className="border-t border-form/15">
            <th scope="row" className="py-0.5 pr-1.5 text-left font-medium text-ink">
              {t.type}
            </th>
            <td className="py-0.5 pr-1.5 text-right font-medium">{sadAmount(t.taxBase)}</td>
            <td className="py-0.5 pr-1.5 text-right font-medium">{pct(t.ratePct)}</td>
            <td className="py-0.5 pr-1.5 text-right font-medium">{sadAmount(t.amount)}</td>
            <td className="py-0.5 text-ink-2">{t.mp || <span className="sr-only">blank</span>}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="border-t border-form/40">
          <th scope="row" colSpan={3} className="py-1 pr-1.5 text-left font-medium text-ink">
            Total
          </th>
          <td className={cx("py-1 pr-1.5 text-right font-semibold", v.provisional ? "text-ink-2" : "text-ink")}>
            {sadAmount(v.taxTotal)}
          </td>
          <td />
        </tr>
      </tfoot>
    </table>
  );
}

function HsCell({ v, explain }: { v: ItemView; explain: boolean }) {
  const f = v.field("33");
  const id = boxAnchor("33", v.item.lineNo);
  if (v.hs.confirmed) {
    return (
      <FormCell box="33" label="HS Code" id={id} className="col-span-4" note={explain ? f?.note : undefined}>
        <span className="block text-[15px] leading-5 font-semibold">{v.hs.code}</span>
        <span className="block text-[11px] leading-4 font-normal text-ink-2">{v.hs.info?.description}</span>
      </FormCell>
    );
  }
  return (
    <FormCell box="33" label="HS Code" id={id} className="col-span-4" tint="carbon">
      <span className="inline-flex rounded-cell bg-carbon-tint px-1.5 py-0.5 text-xs font-medium text-carbon-ink">
        Needs your confirmation
      </span>
      <span className="mt-1 block text-[11px] leading-4 font-normal text-ink-2">
        {v.hs.top
          ? `Top suggestion ${v.hs.top.code}${v.hs.top.confidence === undefined ? "" : `, ${v.hs.top.confidence.toFixed(2)} confidence`}. `
          : "No code suggested. "}
        <Link
          href="/app/declaration/classify/"
          className="text-ink underline decoration-rule-strong hover:decoration-ink print:hidden"
        >
          Confirm on Classify
        </Link>
      </span>
    </FormCell>
  );
}

function ItemBlock({ v, count, explain }: { v: ItemView; count: number; explain: boolean }) {
  const F = (box: string, className: string) => {
    const f = v.field(box);
    return f ? <FieldCell f={f} id={boxAnchor(box, v.item.lineNo)} className={className} explain={explain} /> : null;
  };
  return (
    <section aria-label={`Item ${v.item.itemNo} of ${count}, ${v.shortName}`} className="boe-keep grid grid-cols-12">
      <p className="col-span-12 border-r border-b border-form/30 bg-form-tint/60 px-2 py-1 text-xs font-medium text-form-ink">
        Item {v.item.itemNo} of {count}
        <span className="font-normal text-ink-2">
          {" "}
          · {v.shortName} · invoice line {v.item.lineNo}
        </span>
      </p>
      <Half>
        {F("31", "col-span-6")}
        <FormCell
          box="47"
          label="Calculation of taxes"
          id={boxAnchor("47", v.item.lineNo)}
          className="col-span-6"
        >
          {v.item.noTaxReason ? (
            <p className="mt-1 text-[11px] leading-4 font-normal text-ink">
              No tax worked out. {sentence(v.item.noTaxReason)}
            </p>
          ) : (
            <>
              <TaxTable v={v} />
              {!v.hs.confirmed ? (
                <p className="mt-1 text-[11px] leading-4 font-normal text-ink-2">
                  Provisional: worked out at the top suggestion {v.hs.top?.code} until the HS code is confirmed.
                </p>
              ) : null}
            </>
          )}
        </FormCell>
      </Half>
      <Half>
        {F("32", "col-span-2")}
        <HsCell v={v} explain={explain} />
        {F("34", "col-span-2")}
        {F("35", "col-span-4")}
        {F("37", "col-span-2")}
        {F("38", "col-span-4")}
        {F("41", "col-span-2")}
        {F("42", "col-span-4")}
        {F("46", "col-span-6")}
      </Half>
    </section>
  );
}

/**
 * The Bill of Entry draft laid out like NBR's printed SAD hardcopy: general segment in two
 * halves, one item block per invoice line, accounting box B at the end. Values are the
 * strings to key into ASYCUDA World, verbatim from the draft.
 */
export function SadSheet({ draft, declaration, live, items, ready, explain, permitBlock }: SheetProps) {
  const total = declarationTotal(items);
  const provisional = items.some((i) => i.provisional);
  const untaxed = untaxedLines(items);
  const sample = declaration.kind === "sample";
  const office = sample ? consignment.customsOffice.code : declaration.upload.details.officeCode.trim();

  return (
    <DraftContext.Provider value={draft}>
    <div
      data-print-root
      className="relative min-w-[640px] rounded-cell border-t border-form/30 bg-card text-ink [print-color-adjust:exact] [&>*]:border-l [&>*]:border-l-form/30"
    >
      {/* sheet head: what the form is, and the three header fields at the top right */}
      <div className="grid grid-cols-12 items-stretch">
        <div className="col-span-6 flex items-start justify-between gap-3 border-r border-b border-form/30 px-3 py-2.5">
          <div className="min-w-0">
            <p className="text-base leading-6 font-semibold [font-stretch:112%]">Bill of Entry</p>
            <p className="text-[11px] leading-4 text-ink-2">{draft.form}</p>
            <p className="mt-0.5 text-[11px] leading-4 text-ink-2">
              Draft for {declaration.id}, {sample ? consignment.customsOffice.name : `customs office ${office}`}. Not filed.
            </p>
          </div>
          {ready ? (
            <Stamp tone="form" size="lg" text="Ready to file" className="mt-1 shrink-0 animate-box-in bg-card/60" />
          ) : permitBlock ? (
            <Stamp tone="stamp" size="lg" text={`${permitBlock} missing`} className="mt-1 shrink-0 bg-card/60" />
          ) : null}
        </div>
        <div className="col-span-6 grid grid-cols-3 grid-rows-[1fr_auto]">
          <dl className="contents">
            {draft.header.map((h) => (
              <HeaderField
                key={h.box}
                label={h.label}
                value={h.value}
                placeholder={h.box === "Registration" ? "Assigned by ASYCUDA World" : undefined}
              />
            ))}
          </dl>
          <p className="col-span-3 border-r border-b border-form/30 px-2 py-1.5 text-[11px] leading-4 text-ink-2">
            Office {office}
            {sample ? `: ${consignment.customsOffice.name}` : null}
          </p>
        </div>
      </div>

      <section aria-label="General segment" className="boe-keep grid grid-cols-12">
        <Half>
          <G box="2" className="col-span-6" explain={explain} />
        </Half>
        <Half>
          <G box="1" className="col-span-2" explain={explain} />
          <G box="3" className="col-span-2" explain={explain} />
          <G box="4" className="col-span-2" explain={explain} />
          <G box="5" className="col-span-2" explain={explain} />
          <G box="6" className="col-span-2" explain={explain} />
          <G box="7" className="col-span-2" explain={explain} />
        </Half>

        <Half>
          <G box="8" className="col-span-6" explain={explain} />
        </Half>
        <Half>
          <G box="9" className="col-span-2" explain={explain} />
          <G box="11" className="col-span-2" explain={explain} />
          <G box="13" className="col-span-2" explain={explain} />
          <G box="15" className="col-span-3" explain={explain} />
          <G box="16" className="col-span-3" explain={explain} />
        </Half>

        <Half>
          <G box="14" className="col-span-6" explain={explain} />
        </Half>
        <Half>
          <G box="17" className="col-span-3" explain={explain} />
          <G box="20" className="col-span-3" explain={explain} />
          <G box="22" className="col-span-2" explain={explain} />
          <G box="23" className="col-span-2" explain={explain} />
          <G box="24" className="col-span-2" explain={explain} />
        </Half>

        <Half>
          <G box="18" className="col-span-4" explain={explain} />
          <G box="19" className="col-span-1" explain={explain} />
          <G box="21" className="col-span-1" explain={explain} />
          <G box="25" className="col-span-2" explain={explain} />
          <G box="26" className="col-span-2" explain={explain} />
          <G box="27" className="col-span-2" explain={explain} />
          <G box="29" className="col-span-2" explain={explain} />
          <G box="30" className="col-span-4" explain={explain} />
        </Half>
        <Half>
          <G box="28" className="col-span-6" explain={explain} />
        </Half>

        <Half>
          <G box="40" className="col-span-6" explain={explain} />
        </Half>
        <Half>
          <G box="44" className="col-span-6" explain={explain} />
        </Half>
      </section>

      {items.map((v) => (
        <ItemBlock key={v.item.itemNo} v={v} count={items.length} explain={explain} />
      ))}

      <section aria-label="Accounting" className="boe-keep grid grid-cols-12">
        <Half className="grid-rows-[auto_1fr]">
          <G box="48" className="col-span-3" explain={explain} />
          <G box="49" className="col-span-3" explain={explain} />
          <div className="col-span-6 border-r border-b border-form/30 p-2 text-[11px] leading-4 text-ink-2">
            Boxes 50 to 54 (principal and transit) are not used for IM 4.
          </div>
        </Half>
        <FormCell box="B" label="Accounting details" id="boe-box-B" className="col-span-6">
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-0.5 text-[12px] leading-5">
            {draft.accounting.map((a) => {
              const isTotal = a.label === "Total declaration BDT";
              return (
                <div key={a.label} className="contents">
                  <dt className={cx("font-normal", isTotal ? "text-ink" : "text-ink-2")}>{a.label}</dt>
                  <dd className={cx("text-right", isTotal ? "text-[13px] font-semibold" : "font-medium")}>
                    {isTotal ? sadAmount(total) : a.value || <span className="sr-only">blank</span>}
                  </dd>
                </div>
              );
            })}
          </dl>
          {provisional ? (
            <p className="mt-1 text-[11px] leading-4 font-normal text-ink-2">
              Provisional until every HS code is confirmed.
            </p>
          ) : null}
          {untaxed ? (
            <p className="mt-1 text-[11px] leading-4 font-normal text-ink">
              Leaves out {untaxed}, with no tax worked out.
            </p>
          ) : null}
        </FormCell>
      </section>

      <div className="boe-keep border-r border-b border-form/30 px-3 py-2.5 text-[11px] leading-4 text-ink-2">
        <ul className="flex flex-col gap-1">
          {draft.notes
            .filter((n) => !n.startsWith("Boxes 50 to 54"))
            .map((n) => (
              <li key={n}>{n}</li>
            ))}
          <li>
            Layout after{" "}
            <a
              href={draft.formSource}
              target="_blank"
              rel="noopener noreferrer"
              className="text-ink underline decoration-rule-strong hover:decoration-ink"
            >
              NBR&apos;s SAD hardcopy
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
            . {draft.colourBand}
          </li>
          <li className="text-ink">
            {!sample
              ? "Boxes and taxes worked out by the ClearPath API from your invoice and the details you entered"
              : live
                ? "Sample consignment · boxes and taxes worked out by the ClearPath API"
                : "Round 1 prototype · sample data"}
          </li>
        </ul>
      </div>
    </div>
    </DraftContext.Provider>
  );
}
