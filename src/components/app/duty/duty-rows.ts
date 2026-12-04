// Per-line duty at the codes the agent has picked. Reads the precomputed dutyTable; only a
// line whose picked code differs from the table's code (an agent override, e.g. the LED
// line confirmed as 9405.11.00) falls back to the data module's own dutyFor(), which
// reproduces every candidate's taxIfChosenBdt exactly. Nothing new is calculated here.

import { lineByNo, resolveHs, topCandidate } from "@/lib/declaration";
import {
  dutyFor,
  dutyTable,
  hsCandidates,
  type DutyResult,
  type HsCandidate,
  type LineItem,
  type TaxRates,
} from "@/lib/sample-data";

export type TaxKey = keyof TaxRates & keyof DutyResult;

/** Line 1's code whose 0% VAT is in doubt (SRO 127 exempts only "computer modem"). */
export const ROUTER_VAT_CODE = "8517.62.30";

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
  line: LineItem;
  candidate: HsCandidate;
  result: DutyResult;
  /** false while the line still needs the agent's confirmation (counted at its top candidate) */
  confirmed: boolean;
};

export function dutyRows(hsPick: Record<string, string>): DutyRow[] {
  return hsCandidates.flatMap((cls) => {
    const line = lineByNo(cls.lineNo);
    if (!line) return [];
    const hs = resolveHs(cls, hsPick);
    const candidate = hs.candidate ?? topCandidate(cls);
    const result =
      dutyTable.find((d) => d.lineNo === cls.lineNo && d.hsCode === candidate.code) ?? dutyFor(line, candidate);
    return [{ line, candidate, result, confirmed: hs.confirmed }];
  });
}

export type DutySums = Record<TaxKey | "avBdt" | "totalTax" | "avPlusTax", number> & {
  avUsd: number;
  cifUsd: number;
  landingChargeUsd: number;
  /** total tax as a share of assessable value, % to two decimals */
  effectivePct: number;
};

export function dutySums(rows: DutyRow[]): DutySums {
  const sum = (f: (r: DutyResult) => number) => rows.reduce((n, r) => n + f(r.result), 0);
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
    effectivePct: Math.round((totalTax / avBdt) * 10000) / 100,
  };
}

/** The line that carries the most tax: the chart's default selection. */
export function largestTaxLine(rows: DutyRow[]): number {
  return rows.reduce((a, b) => (b.result.totalTax > a.result.totalTax ? b : a)).line.lineNo;
}
