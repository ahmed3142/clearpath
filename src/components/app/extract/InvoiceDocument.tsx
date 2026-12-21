"use client";

import type { CSSProperties, ReactNode } from "react";
import { consignment, lineItems } from "@/lib/sample-data";
import { cx } from "@/lib/cx";
import { shortDate, withoutSampleMark } from "@/components/app/queue/text";
import { bankName } from "@/components/app/upload/documents";
import { usdInWords } from "./amount-words";

// The supplier's commercial invoice, drawn in HTML/CSS on an A4 sheet. Sizes are in cqw
// (per cent of the sheet's width) and positions in per cent of the sheet, so the line
// items sit exactly where lineItems[].invoiceSource.bbox says they are and the highlight
// overlays line up at any width. The supplier prints in its own style: capitals and
// western digit grouping, which is why this sheet does not use the app's formatters.

const n2 = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const n1 = new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const n0 = new Intl.NumberFormat("en-US");

const { invoice, lc, transport, exporter, importer, packages } = consignment;
const docDate = (iso: string) => shortDate(iso).toUpperCase();
const caps = (s: string) => withoutSampleMark(s).toUpperCase();

const totalQty = lineItems.reduce((n, l) => n + l.quantity, 0);
const lastCarton = packages.count;

/** Table columns, in cqw. They add up to the 90cqw between the 5% margins. */
const COLS = "grid-cols-[4cqw_51cqw_10cqw_11cqw_14cqw]";

function At({ top, children, className, style }: { top: number; children?: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <div className={cx("absolute right-[5%] left-[5%]", className)} style={{ top: `${top}%`, ...style }}>
      {children}
    </div>
  );
}

function Label({ children }: { children: ReactNode }) {
  return <span className="text-[length:2cqw] text-ink-2">{children}</span>;
}

export type InvoiceDocumentProps = {
  selected: number | null;
  hovered: number | null;
  onSelect: (lineNo: number) => void;
  onHover: (lineNo: number | null) => void;
};

export function InvoiceDocument({ selected, hovered, onSelect, onHover }: InvoiceDocumentProps) {
  return (
    <div
      className="@container relative aspect-[210/297] w-full rounded-[2px] bg-card text-ink shadow-[0_1px_2px_rgb(23_32_51/0.06),0_10px_28px_-12px_rgb(23_32_51/0.22)] [font-stretch:84%]"
      lang="en"
    >
      {/* Letterhead */}
      <At top={4}>
        <p className="text-[length:2.75cqw] leading-tight font-semibold [font-stretch:100%]">{caps(exporter.name)}</p>
        <p className="mt-[0.4cqw] text-[length:2cqw] text-ink-2">{caps(exporter.address)}</p>
      </At>
      <At top={10} className="border-t border-ink" />

      <At top={11.4} className="text-center">
        <p className="text-[length:3cqw] leading-none font-semibold [font-stretch:112%]">COMMERCIAL INVOICE</p>
      </At>

      {/* Buyer and invoice particulars */}
      <At top={16.2} className="grid grid-cols-2 gap-[4cqw] text-[length:2.05cqw] leading-[1.3]">
        <div>
          <Label>BUYER / CONSIGNEE</Label>
          <p className="font-semibold">{caps(importer.name)}</p>
          <p>{caps(importer.address)}, BANGLADESH</p>
          <p>BIN: {importer.bin}</p>
          <p>IRC: {importer.irc}</p>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-[2cqw]">
          <dt>
            <Label>INVOICE NO.</Label>
          </dt>
          <dd className="font-semibold">{invoice.number}</dd>
          <dt>
            <Label>DATE</Label>
          </dt>
          <dd>{docDate(invoice.date)}</dd>
          <dt>
            <Label>L/C NO.</Label>
          </dt>
          <dd>
            {lc.number} DT {docDate(lc.date)}
          </dd>
          <dt>
            <Label>ISSUING BANK</Label>
          </dt>
          <dd>
            {bankName(lc.bankName).toUpperCase()}, {lc.branch.toUpperCase()}
          </dd>
          <dt>
            <Label>TERMS</Label>
          </dt>
          <dd>
            {invoice.incoterm} {invoice.namedPlace.toUpperCase()}
          </dd>
        </dl>
      </At>

      <At top={28} className="grid grid-cols-2 gap-[4cqw] text-[length:2.05cqw] leading-[1.3]">
        <dl className="grid grid-cols-[auto_1fr] gap-x-[2cqw]">
          <dt>
            <Label>FROM</Label>
          </dt>
          <dd>
            {transport.portOfLoading.name.toUpperCase()}, CHINA
          </dd>
          <dt>
            <Label>VESSEL</Label>
          </dt>
          <dd>
            {caps(transport.vessel)} V.{transport.voyage}
          </dd>
        </dl>
        <dl className="grid grid-cols-[auto_1fr] gap-x-[2cqw]">
          <dt>
            <Label>TO</Label>
          </dt>
          <dd>CHITTAGONG, BANGLADESH</dd>
          <dt>
            <Label>B/L NO.</Label>
          </dt>
          <dd>{transport.blNumber}</dd>
        </dl>
      </At>

      {/* Line items. Each row band sits on its bbox (y to y+h, plus a quarter point either side). */}
      <At
        top={32.6}
        className={cx("grid h-[4.1%] items-center border-y border-ink text-[length:2cqw] leading-tight text-ink-2", COLS)}
      >
        <span className="px-[0.8cqw]">NO.</span>
        <span className="px-[0.8cqw]">DESCRIPTION OF GOODS</span>
        <span className="px-[0.8cqw] text-right">QTY (PCS)</span>
        <span className="px-[0.8cqw] text-right">UNIT PRICE USD</span>
        <span className="px-[0.8cqw] text-right">AMOUNT USD</span>
      </At>

      {lineItems.map((l) => {
        const b = l.invoiceSource.bbox;
        return (
          <div
            key={l.lineNo}
            className={cx("absolute grid items-center text-[length:2.4cqw] leading-[1.1]", COLS)}
            style={{ left: `${b.x}%`, width: `${b.w}%`, top: `${b.y - 0.25}%`, height: `${b.h + 0.5}%` }}
          >
            <span className="px-[0.8cqw]">{l.lineNo}</span>
            <span className="px-[0.8cqw]">{l.rawText}</span>
            <span className="px-[0.8cqw] text-right">{n0.format(l.quantity)}</span>
            <span className="px-[0.8cqw] text-right">{n2.format(l.unitPriceUsd)}</span>
            <span className="px-[0.8cqw] text-right">{n2.format(l.lineValueUsd)}</span>
          </div>
        );
      })}

      {/* Totals */}
      <At top={70.6} className={cx("grid text-[length:2.05cqw] leading-[1.36]", COLS)}>
        <span />
        <span className="px-[0.8cqw]">
          <Label>COUNTRY OF ORIGIN:</Label> CHINA
        </span>
        <span className="px-[0.8cqw] text-right font-semibold">{n0.format(totalQty)}</span>
        <span className="px-[0.8cqw] text-right">
          <Label>FOB</Label>
        </span>
        <span className="px-[0.8cqw] text-right">{n2.format(invoice.fobTotalUsd)}</span>

        <span />
        <span />
        <span />
        <span className="px-[0.8cqw] text-right">
          <Label>FREIGHT</Label>
        </span>
        <span className="px-[0.8cqw] text-right">{n2.format(invoice.freightUsd)}</span>

        <span />
        <span />
        <span />
        <span className="px-[0.8cqw] text-right">
          <Label>INSURANCE</Label>
        </span>
        <span className="px-[0.8cqw] text-right">{n2.format(invoice.insuranceUsd)}</span>

        <span />
        <span className="col-span-3 border-t border-ink px-[0.8cqw] text-right font-semibold">
          TOTAL {invoice.incoterm} {invoice.namedPlace.toUpperCase()} USD
        </span>
        <span className="border-t border-ink px-[0.8cqw] text-right font-semibold">{n2.format(invoice.cifTotalUsd)}</span>
      </At>

      <At top={79.4} className="text-[length:2cqw]">
        <p>SAY TOTAL: {usdInWords(invoice.cifTotalUsd)}.</p>
      </At>

      {/* Shipping marks and packing */}
      <At top={82.4} className="grid grid-cols-2 gap-[4cqw] text-[length:2cqw] leading-[1.25]">
        <div>
          <Label>SHIPPING MARKS</Label>
          <p>DDL/CTG</p>
          <p>L/C NO. {lc.number}</p>
          <p>C/NO. 1-{lastCarton}</p>
          <p>MADE IN CHINA</p>
        </div>
        <div>
          <Label>PACKING</Label>
          <p>
            {n0.format(packages.count)} {packages.kind.toUpperCase()}
          </p>
          <p>
            G.W. {n1.format(consignment.grossKg)} KGS · N.W. {n1.format(consignment.netKg)} KGS
          </p>
          <p>MEAS. {n1.format(consignment.volumeCbm)} CBM</p>
          <p>
            1 X {transport.container.size} {transport.container.number}
          </p>
        </div>
      </At>

      <At top={92.4} className="flex justify-end">
        <div className="w-[44cqw] text-[length:2cqw] leading-tight">
          <p>FOR {caps(exporter.name)}</p>
          <svg viewBox="0 0 120 24" className="mt-[0.4cqw] h-[3.4cqw] w-auto text-ink/70" aria-hidden="true">
            <path
              d="M4 17c6-9 10-12 12-9s-4 10 1 9 7-12 11-10-2 9 3 8 6-7 9-6 0 6 4 5 5-4 8-4 2 3 6 2 10-3 16-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <p className="border-t border-ink/60 pt-[0.4cqw] text-ink-2">AUTHORISED SIGNATORY</p>
        </div>
      </At>

      {/* Highlight overlays, one per extracted line, from the line's source bbox. */}
      {lineItems.map((l) => {
        const b = l.invoiceSource.bbox;
        const isSelected = selected === l.lineNo;
        const isHovered = !isSelected && hovered === l.lineNo;
        return (
          <button
            key={l.lineNo}
            type="button"
            id={`invoice-line-${l.lineNo}`}
            aria-pressed={isSelected}
            aria-controls={`extracted-line-${l.lineNo}`}
            aria-label={`Invoice line ${l.lineNo}, ${l.shortName}`}
            onClick={() => onSelect(l.lineNo)}
            onMouseEnter={() => onHover(l.lineNo)}
            onMouseLeave={() => onHover(null)}
            className={cx(
              "absolute cursor-pointer rounded-[2px] border mix-blend-multiply transition-[background-color,border-color] duration-150 ease-form",
              isSelected
                ? "border-form bg-form-tint"
                : isHovered
                  ? "border-form/60 bg-form-tint/60"
                  : "border-dashed border-form/35 bg-transparent",
            )}
            style={{ left: `${b.x}%`, top: `${b.y}%`, width: `${b.w}%`, height: `${b.h}%` }}
          />
        );
      })}
    </div>
  );
}

/** Invoice particulars for the caption above the sheet. */
export const invoiceCaption = `Invoice ${invoice.number} · ${shortDate(invoice.date)}${invoice.pages > 1 ? ` · page 1 of ${invoice.pages}` : ""}`;
