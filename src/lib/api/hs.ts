// HS codes from the ClearPath API: the top codes for each invoice line
// (POST /v1/hs/suggest), one code the agent typed (GET /v1/tariff/{code}), and the tax each
// would put on its line (POST /v1/duty/calculate). Nothing is calculated here.

import { ApiError, getJson, postJson } from "@/lib/api/client";
import { HS_CODE, type HsCodeInfo } from "@/lib/declaration";
import type { CurrentDeclaration, DeclarationLine } from "@/lib/current-declaration";
import { consignment, type TaxRates } from "@/lib/sample-data";
import { taxMoney } from "@/lib/uploaded";

export const SUGGEST_PATH = "/v1/hs/suggest";
export const DUTY_PATH = "/v1/duty/calculate";
export const TARIFF_PATH = "/v1/tariff";

/** Codes shown for each line. */
const TOP = 3;
/** The longest description the API takes, and the most lines in one request. */
const MAX_DESCRIPTION = 500;
const MAX_LINES = 100;

export type HsLine = Pick<DeclarationLine, "lineNo" | "rawText" | "lineValueUsd">;

/** What the HS codes of an invoice are worked out from: its lines and its money. */
export type HsConsignment = {
  /** Absent while an uploaded invoice lacks some of it; needs then names what is missing. */
  money?: { exchangeRate: number; freightUsd: number; insuranceUsd: number };
  needs?: string[];
  lines: HsLine[];
};

/**
 * A code the agent can choose for a line. The model's score is left out on purpose: it only
 * orders the codes, and no screen may show it as a probability.
 */
export type HsOption = HsCodeInfo & {
  reason: string;
  /** All import taxes on the line at this code, in taka. Absent when it could not be worked out. */
  taxBdt?: number;
  /** Set when customs may tax a value other than the invoice price. */
  valuationNote?: string;
};

export type Suggestions = {
  byLine: Record<number, HsOption[]>;
  /** Why some taxes in taka are missing, when the duty request failed. */
  taxError?: string;
};

export function hsConsignment(declaration: CurrentDeclaration): HsConsignment {
  const lines = declaration.lines.map(({ lineNo, rawText, lineValueUsd }) => ({ lineNo, rawText, lineValueUsd }));
  if (declaration.kind === "upload") {
    const money = taxMoney(declaration.upload);
    return "needs" in money ? { needs: money.needs, lines } : { money, lines };
  }
  return {
    money: {
      exchangeRate: consignment.exchangeRate.usdBdt,
      freightUsd: consignment.invoice.freightUsd,
      insuranceUsd: consignment.invoice.insuranceUsd,
    },
    lines,
  };
}

/** "85176230", "8517 62 30" → "8517.62.30"; undefined when it is not 8 digits. */
export function normaliseHsCode(typed: string): string | undefined {
  const digits = typed.replace(/[\s.-]/g, "");
  return /^[0-9]{8}$/.test(digits) ? `${digits.slice(0, 4)}.${digits.slice(4, 6)}.${digits.slice(6)}` : undefined;
}

// ---------- requests ----------

export function suggestRequest(lines: readonly HsLine[]) {
  return {
    limit: TOP,
    lines: lines
      .map((l) => ({ lineNo: l.lineNo, description: l.rawText.trim().slice(0, MAX_DESCRIPTION) }))
      .filter((l) => l.description !== ""),
  };
}

const NO_RATES: TaxRates = { cd: 0, sd: 0, vat: 0, ait: 0, rd: 0, at: 0 };

type DutyLine = { lineNo: number; hsCode: string; fobUsd: number; rates?: TaxRates };

/**
 * The duty request for one code per line, or undefined when there is no code or no money to price with. The whole invoice goes every time, because freight
 * and insurance are split over all its lines by value. A line with no code to price (none
 * chosen, or a duty set in taka, which the API refuses) is sent at given rates of 0 only to
 * keep that split right, and its answer is never read.
 */
export function dutyRequest(c: HsConsignment, codes: Readonly<Record<number, string | undefined>>) {
  const anyCode = c.lines.map((l) => codes[l.lineNo]).find((code) => code !== undefined);
  if (anyCode === undefined || c.money === undefined) return undefined;
  return {
    ...c.money,
    lines: c.lines.map((l): DutyLine => {
      const code = codes[l.lineNo];
      const line = { lineNo: l.lineNo, hsCode: code ?? anyCode, fobUsd: l.lineValueUsd ?? 0 };
      return code === undefined ? { ...line, rates: NO_RATES } : line;
    }),
  };
}

// ---------- answers ----------

type CodeOut = {
  code: string;
  description: string;
  rates: TaxRates | null;
  ttiPct: number | null;
  manualReason: string | null;
};
type CandidateOut = CodeOut & { context: string | null; reason: string };
type SuggestResponse = { lines: { lineNo: number; candidates: CandidateOut[] }[] };
type DutyResponse = { lines: { lineNo: number; hsCode: string; totalTax: number; valuationNote: string | null }[] };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isTextOrNull = (v: unknown): boolean => v === null || typeof v === "string";
const isRates = (v: unknown): boolean =>
  isObject(v) && Object.keys(NO_RATES).every((k) => typeof v[k] === "number");

/** One tariff line: either percentages, or the reason it has none. */
export function isTariffLine(v: unknown): v is CodeOut {
  if (!isObject(v) || typeof v.code !== "string" || !HS_CODE.test(v.code) || typeof v.description !== "string") {
    return false;
  }
  return typeof v.manualReason === "string"
    ? v.rates === null && v.ttiPct === null
    : v.manualReason === null && isRates(v.rates) && typeof v.ttiPct === "number";
}

const isCandidate = (v: unknown): boolean =>
  isTariffLine(v) && "context" in v && isTextOrNull(v.context) && "reason" in v && typeof v.reason === "string";

export function isSuggestResponse(v: unknown): v is SuggestResponse {
  return (
    isObject(v) &&
    Array.isArray(v.lines) &&
    v.lines.every(
      (l) =>
        isObject(l) && typeof l.lineNo === "number" && Array.isArray(l.candidates) && l.candidates.every(isCandidate),
    )
  );
}

export function isDutyResponse(v: unknown): v is DutyResponse {
  return (
    isObject(v) &&
    Array.isArray(v.lines) &&
    v.lines.every(
      (l) =>
        isObject(l) &&
        typeof l.lineNo === "number" &&
        typeof l.hsCode === "string" &&
        typeof l.totalTax === "number" &&
        isTextOrNull(l.valuationNote),
    )
  );
}

const unexpected = () => new ApiError("The ClearPath API answered in an unexpected format.");

function option(c: CodeOut, reason: string, context: string | null): HsOption {
  return {
    code: c.code,
    description: c.description,
    ...(context ? { context } : {}),
    rates: c.rates,
    ttiPct: c.ttiPct,
    ...(c.manualReason ? { manualReason: c.manualReason } : {}),
    reason,
  };
}

// ---------- calls ----------

type LineTax = { taxBdt: number; valuationNote?: string };

/** The tax on each line at the codes given, by line number. Lines without a code are left out. */
async function fetchTaxes(
  base: string,
  c: HsConsignment,
  codes: Readonly<Record<number, string | undefined>>,
  signal?: AbortSignal,
): Promise<Record<number, LineTax>> {
  const body = dutyRequest(c, codes);
  if (!body) return {};
  const data = await postJson<unknown>(base, DUTY_PATH, body, signal);
  if (!isDutyResponse(data)) throw unexpected();
  return Object.fromEntries(
    data.lines
      .filter((l) => codes[l.lineNo] === l.hsCode)
      .map((l) => [l.lineNo, { taxBdt: l.totalTax, ...(l.valuationNote ? { valuationNote: l.valuationNote } : {}) }]),
  );
}

/** Fetches taxes, or says why not. Only a cancelled request rejects. */
async function tryTaxes(...args: Parameters<typeof fetchTaxes>): Promise<{ taxes: Record<number, LineTax>; error?: string }> {
  try {
    return { taxes: await fetchTaxes(...args) };
  } catch (error) {
    if (error instanceof ApiError) return { taxes: {}, error: error.message };
    throw error;
  }
}

/** A code the duty endpoint can price: one taxed by percentages. */
const priceable = (o: HsOption | undefined): string | undefined => (o && o.rates ? o.code : undefined);

/**
 * The top codes for every line, each with the line's tax in taka. If only the duty request
 * fails the codes still come back, with the reason the taka is missing.
 */
export async function fetchSuggestions(base: string, c: HsConsignment, signal?: AbortSignal): Promise<Suggestions> {
  const { limit, lines } = suggestRequest(c.lines);
  if (lines.length === 0) return { byLine: {} };
  const answers = await Promise.all(
    Array.from({ length: Math.ceil(lines.length / MAX_LINES) }, async (_, i) => {
      const body = { limit, lines: lines.slice(i * MAX_LINES, (i + 1) * MAX_LINES) };
      const data = await postJson<unknown>(base, SUGGEST_PATH, body, signal);
      if (!isSuggestResponse(data)) throw unexpected();
      return data.lines;
    }),
  );
  const options = new Map(
    answers.flat().map((l) => [l.lineNo, l.candidates.slice(0, TOP).map((k) => option(k, k.reason, k.context))]),
  );
  // One duty request per rank: each prices the invoice with that rank's code on every line.
  const ranks = await Promise.all(
    Array.from({ length: TOP }, (_, rank) =>
      tryTaxes(
        base,
        c,
        Object.fromEntries(c.lines.map((l) => [l.lineNo, priceable(options.get(l.lineNo)?.[rank])])),
        signal,
      ),
    ),
  );
  const byLine = Object.fromEntries(
    [...options].map(([lineNo, list]) => [lineNo, list.map((o, rank) => ({ ...o, ...ranks[rank].taxes[lineNo] }))]),
  );
  const taxError = ranks.find((r) => r.error)?.error;
  return { byLine, ...(taxError ? { taxError } : {}) };
}

/** A code the agent typed, checked against the tariff and priced for its line. */
export async function fetchCode(
  base: string,
  c: HsConsignment,
  lineNo: number,
  code: string,
  signal?: AbortSignal,
): Promise<HsOption> {
  const data = await getJson<unknown>(base, `${TARIFF_PATH}/${encodeURIComponent(code)}`, signal);
  if (!isTariffLine(data) || data.code !== code) throw unexpected();
  const found = option(data, "You entered this code. The wording is the Operative Tariff's short text.", null);
  const { taxes } = await tryTaxes(base, c, { [lineNo]: priceable(found) }, signal);
  return { ...found, ...taxes[lineNo] };
}
