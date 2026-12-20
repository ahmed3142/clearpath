// Per-line duty at the codes the agent has picked. An uploaded invoice has rows only with the
// API's Bill of Entry. With the ClearPath API's Bill of Entry
// (LiveBoe), every line's value, rates and taxes are the API's; the browser only adds them up
// and takes percentages. Without it, this reads the sample's precomputed dutyTable; only a
// line whose picked code differs from the table's code (an agent override, e.g. the LED
// line confirmed as 9405.11.00) falls back to the data module's own dutyFor(), which
// reproduces every candidate's taxIfChosenBdt exactly.

import { itemViews, nameLines, type ItemView } from "@/components/app/boe/boe-model";
import { boxNumber, type LiveBoe } from "@/lib/api/boe";
import type { CurrentDeclaration } from "@/lib/current-declaration";
import { lineByNo, resolveHs, topCandidate, type HsCodeInfo, type HsInfo } from "@/lib/declaration";
import { usd } from "@/lib/format";
import {
  consignment,
  dutyFor,
  dutyTable,
  hsCandidates,
  routerVatExposure,
  ttiFor,
  type DutyResult,
  type SadTaxRow,
  type SadTaxType,
  type TaxRates,
} from "@/lib/sample-data";

export type TaxKey = keyof TaxRates & keyof DutyResult;

/** Line 1's code whose 0% VAT is in doubt (SRO 127 exempts only "computer modem"). */
const ROUTER_VAT_CODE = "8517.62.30";

/** Tax columns in SAD Box 47's row order, as the Bill of Entry and the landing hero print them: CD, RD, SD, VAT, AT, AIT. */
export const TAXES: ReadonlyArray<{ key: TaxKey; label: string; name: string }> = [
  { key: "cd", label: "CD", name: "Customs duty" },
  { key: "rd", label: "RD", name: "Regulatory duty" },
  { key: "sd", label: "SD", name: "Supplementary duty" },
  { key: "vat", label: "VAT", name: "Value added tax" },
  { key: "at", label: "AT", name: "Advance tax" },
  { key: "ait", label: "AIT", name: "Advance income tax" },
];

export type DutyRow = {
  line: { lineNo: number; shortName: string };
  /** The code the line is taxed at; undefined while it has none. */
  hsCode?: string;
  /** undefined when no tax could be worked out: noTaxReason says why, and no total counts the line. */
  result?: DutyResult;
  noTaxReason?: string;
  /** false while the line still needs the agent's confirmation (counted at its top candidate) */
  confirmed: boolean;
  /** The tariff shows 0% VAT, but the exemption order's wording may not cover the goods. */
  vatInDoubt: boolean;
};

export function dutyRows(
  declaration: CurrentDeclaration,
  hsPick: Record<string, string>,
  live?: LiveBoe,
  hsInfo: HsInfo = {},
): DutyRow[] {
  if (live) return liveRows(declaration, hsPick, live, hsInfo);
  return declaration.kind === "sample" ? sampleRows(hsPick, hsInfo) : [];
}

function sampleRows(hsPick: Record<string, string>, hsInfo: HsInfo): DutyRow[] {
  return hsCandidates.flatMap((cls): DutyRow[] => {
    const line = lineByNo(cls.lineNo);
    if (!line) return [];
    const hs = resolveHs(cls, hsPick, hsInfo);
    // A confirmed code is never swapped for the top candidate, even when the sample has no rates for it.
    const code = hs.code ?? topCandidate(cls).code;
    const info: HsCodeInfo | undefined = hs.confirmed ? hs.info : topCandidate(cls);
    const row = { line, hsCode: code, confirmed: hs.confirmed, vatInDoubt: code === ROUTER_VAT_CODE };
    if (!info?.rates) {
      return [{ ...row, vatInDoubt: false, noTaxReason: info?.manualReason ?? `The sample has no tax rates for ${code}.` }];
    }
    const result =
      dutyTable.find((d) => d.lineNo === cls.lineNo && d.hsCode === code) ?? dutyFor(line, { code, rates: info.rates });
    return [{ ...row, result }];
  });
}

function liveRows(
  declaration: CurrentDeclaration,
  hsPick: Record<string, string>,
  live: LiveBoe,
  hsInfo: HsInfo,
): DutyRow[] {
  const { usdBdt } = valueBasis(live);
  return itemViews(declaration, hsPick, live, hsInfo).map((v, i) => {
    const { lineNo, noTaxReason } = v.item;
    // The answer's own code, not the pick: while a new answer loads, these taxes are for the old code.
    const hsCode = live.draft.items[i].hsCode ?? undefined;
    const result = hsCode && !noTaxReason ? liveResult(v, hsCode, usdBdt) : undefined;
    return {
      line: { lineNo, shortName: v.shortName },
      hsCode,
      result,
      noTaxReason,
      confirmed: v.hs.confirmed,
      vatInDoubt: result !== undefined && live.checks.some((c) => c.id === `vat-wording-${lineNo}`),
    };
  });
}

/** A line's Boxes 42, 46 and 47 from the API, with the landing charge that links them (1% of CIF). */
function liveResult(v: ItemView, hsCode: string, usdBdt: number): DutyResult {
  const tax = Object.fromEntries(v.taxes.map((t) => [t.type, t])) as Record<SadTaxType, SadTaxRow>;
  const rates: TaxRates = {
    cd: tax.CD.ratePct,
    sd: tax.SD.ratePct,
    vat: tax.VAT.ratePct,
    ait: tax.AIT.ratePct,
    rd: tax.RD.ratePct,
    at: tax.AT.ratePct,
  };
  const cifCents = Math.round(boxNumber(v.item.boxes, "42") * 100);
  const landingCents = Math.round((cifCents * consignment.valuation.landingChargePct) / 100);
  const avBdt = tax.CD.taxBase;
  return {
    lineNo: v.item.lineNo,
    hsCode,
    rates,
    cifUsd: cifCents / 100,
    landingChargeUsd: landingCents / 100,
    avUsd: (cifCents + landingCents) / 100,
    exchangeRate: usdBdt,
    avBdt,
    cd: tax.CD.amount,
    rd: tax.RD.amount,
    sdBase: tax.SD.taxBase,
    sd: tax.SD.amount,
    vatBase: tax.VAT.taxBase,
    vat: tax.VAT.amount,
    at: tax.AT.amount,
    ait: tax.AIT.amount,
    totalTax: v.taxTotal,
    avPlusTax: avBdt + v.taxTotal,
    effectivePct: share(v.taxTotal, avBdt),
    ttiPct: ttiFor(rates),
  };
}

/** part as a share of whole, % to two decimals */
function share(part: number, whole: number): number {
  return Math.round((part / whole) * 10000) / 100;
}

/** Boxes 22 and 23, which the assessable values start from. */
export function valueBasis(live?: LiveBoe): { invoiceValue: string; usdBdt: number } {
  if (!live) {
    return { invoiceValue: usd(consignment.invoice.cifTotalUsd), usdBdt: consignment.exchangeRate.usdBdt };
  }
  const { general } = live.draft;
  return { invoiceValue: general.find((f) => f.box === "22")?.value ?? "", usdBdt: boxNumber(general, "23") };
}

/** Sums over the lines that have a tax. leftOut names the others; with any, these are not the consignment's totals. */
export type DutySums = Record<TaxKey | "avBdt" | "totalTax" | "avPlusTax", number> & {
  avUsd: number;
  cifUsd: number;
  landingChargeUsd: number;
  /** total tax as a share of assessable value, % to two decimals */
  effectivePct: number;
  taxedLines: number;
  /** "line 5", "lines 4 and 5" */
  leftOut?: string;
  /** a line is counted at a code the agent has not confirmed */
  provisional: boolean;
};

export function dutySums(rows: DutyRow[]): DutySums {
  const results = rows.flatMap((r) => r.result ?? []);
  const sum = (f: (r: DutyResult) => number) => results.reduce((n, r) => n + f(r), 0);
  const cents = (f: (r: DutyResult) => number) => Math.round(sum((r) => Math.round(f(r) * 100))) / 100;
  const avBdt = sum((r) => r.avBdt);
  const totalTax = sum((r) => r.totalTax);
  return {
    avBdt,
    cd: sum((r) => r.cd),
    rd: sum((r) => r.rd),
    sd: sum((r) => r.sd),
    vat: sum((r) => r.vat),
    ait: sum((r) => r.ait),
    at: sum((r) => r.at),
    totalTax,
    avPlusTax: sum((r) => r.avPlusTax),
    cifUsd: cents((r) => r.cifUsd),
    landingChargeUsd: cents((r) => r.landingChargeUsd),
    avUsd: cents((r) => r.avUsd),
    effectivePct: share(totalTax, avBdt),
    taxedLines: results.length,
    leftOut: nameLines(rows.filter((r) => !r.result).map((r) => r.line.lineNo)),
    provisional: rows.some((r) => r.result && !r.confirmed),
  };
}

/** "6 items", "1 item", or "5 of 6 items" when the sums leave some out. */
export function countOf(sums: DutySums, rows: DutyRow[], noun: "items" | "lines"): string {
  if (sums.leftOut) return `${sums.taxedLines} of ${rows.length} ${noun}`;
  return `${rows.length} ${rows.length === 1 ? noun.slice(0, -1) : noun}`;
}

/** The line that carries the most tax: the chart's default selection. */
export function largestTaxLine(rows: DutyRow[]): number {
  const tax = (r: DutyRow) => r.result?.totalTax ?? -1;
  return rows.reduce((a, b) => (tax(b) > tax(a) ? b : a)).line.lineNo;
}

/** A line's tax if customs charges VAT at the standard rate instead. No later tax is built on VAT. */
export function vatIfCharged(r: DutyResult): { vatPct: number; extraVat: number; totalTax: number; ttiPct: number } {
  const vatPct = routerVatExposure.vatPctIfCharged;
  const extraVat = Math.round((r.vatBase * vatPct) / 100) - r.vat;
  return { vatPct, extraVat, totalTax: r.totalTax + extraVat, ttiPct: ttiFor({ ...r.rates, vat: vatPct }) };
}
