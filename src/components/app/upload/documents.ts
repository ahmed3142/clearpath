// The four shipping documents of the sample consignment, and what each one gives the
// Bill of Entry. Every value is read from src/lib/sample-data.ts.

import { count, kg, usd } from "@/lib/format";
import { consignment, validations } from "@/lib/sample-data";
import { withoutSampleMark } from "@/components/app/queue/text";

export type DocId = "commercial-invoice" | "packing-list" | "bill-of-lading" | "letter-of-credit";

export type FoundValue = {
  /** SAD box the value lands in */
  box: string;
  /** as the data module has it, "(sample)" marker included; render with <SampleName> */
  value: string;
  sub?: string;
};

export type DocSlot = {
  id: DocId;
  name: string;
  /** sample file name, built from the document's own number */
  file: string;
  /** pages read; the invoice page count comes from the data, the rest are sample values */
  pages: number;
  explain: string;
  found: FoundValue[];
  /** a fact read from the document that is not itself a box value */
  note?: string;
};

const { invoice, lc, transport, exporter, importer, packages } = consignment;

/** The bank's name as the screens print it: no "(fictional)" mark and no "Sample" prefix. */
export const bankName = (name: string): string => withoutSampleMark(name).replace(/^Sample\s+/i, "");
const lcCheck = validations.find((v) => v.id === "lc-covers-invoice");

export const DOCUMENTS: DocSlot[] = [
  {
    id: "commercial-invoice",
    name: "Commercial invoice",
    file: `Invoice ${invoice.number}.pdf`,
    pages: invoice.pages,
    explain: "The supplier's bill: each item, its quantity and price, and the delivery terms.",
    found: [
      { box: "2", value: exporter.name, sub: "Exporter" },
      { box: "8", value: importer.name, sub: `Importer · BIN ${importer.bin}` },
      { box: "22", value: usd(invoice.cifTotalUsd), sub: `${invoice.incoterm} ${invoice.namedPlace}` },
    ],
  },
  {
    id: "packing-list",
    name: "Packing list",
    file: `Packing list ${invoice.number}.pdf`,
    pages: 1,
    explain: "How the goods are packed: cartons, carton numbers and weights for each invoice line.",
    found: [
      { box: "6", value: `${count(packages.count)} ${packages.kind}`, sub: `Package code ${packages.code}` },
    ],
    note: `${kg(consignment.grossKg)} gross · ${kg(consignment.netKg)} net`,
  },
  {
    id: "bill-of-lading",
    name: "Bill of lading",
    file: `BL ${transport.blNumber}.pdf`,
    pages: 1,
    explain:
      "The shipping line's receipt for the cargo. Customs matches its number and vessel against the import manifest (IGM).",
    found: [
      { box: "40", value: transport.blNumber, sub: `IGM line ${transport.igmLine}` },
      {
        box: "18",
        value: transport.vessel,
        sub: `Voyage ${transport.voyage} · flag ${transport.vesselFlag}`,
      },
    ],
  },
  {
    id: "letter-of-credit",
    name: "L/C copy",
    file: `LC ${lc.number}.pdf`,
    pages: 2,
    explain: "The letter of credit your bank opened to pay the supplier. Its number goes on the Bill of Entry.",
    found: [
      {
        box: "28",
        value: `L/C ${lc.number}`,
        sub: `${bankName(lc.bankName)}, ${lc.branch}`,
      },
    ],
    note:
      lcCheck?.result === "pass"
        ? `Covers the invoice, ${usd(lc.amountUsd - invoice.cifTotalUsd)} to spare`
        : lcCheck?.detail,
  },
];

/** Every page of every document, in reading order. */
export const PAGES: Array<{ doc: DocId; page: number }> = DOCUMENTS.flatMap((d) =>
  Array.from({ length: d.pages }, (_, i) => ({ doc: d.id, page: i + 1 })),
);

/** About 2.5 s for the whole set. */
export const PAGE_MS = Math.round(2500 / PAGES.length);
