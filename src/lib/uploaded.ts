// A declaration made from the agent's own invoice: what the reader found, the agent's
// corrections, and the shipment details the invoice does not give. Plain functions only; the
// demo store keeps the result. Nothing here comes from the sample, and nothing is guessed: a
// value nobody gave stays empty, and a sum that does not add up is flagged, never fixed.

import {
  HEADER_FIELDS,
  isIssue,
  isReader,
  isSource,
  isValue,
  LINE_FIELDS,
  type Extraction,
  type HeaderField,
  type Issue,
  type LineField,
  type Reader,
} from "./api/extract";
import { DETAIL_KEYS, detailProblem, EMPTY_DETAILS, isIsoDate, type DetailKey, type Details } from "./shipment-details";
import { groupWestern, type SourceRef } from "./sample-data";

export type Value = string | number | null;

/** One value: what it is now, where it stands on the page, and what the reader gave. */
export type Cell = { value: Value; source: SourceRef | null; read: Value };

export type UploadedLine = {
  lineNo: number;
  /** The line's place in the invoice's table. Absent on a line the agent added. */
  row?: number;
  cells: Record<LineField, Cell>;
};

export type Uploaded = {
  /** Changes with every invoice loaded, so nothing worked out for one is shown for another. */
  key: string;
  fileName: string;
  reader: Reader;
  /** The pages' sizes. Their pictures are kept in memory only, beside this. */
  pages: { page: number; width: number; height: number }[];
  header: Record<HeaderField, Cell>;
  lines: UploadedLine[];
  /** What the API reported that cannot be checked again here, such as "backup-reader". */
  notices: Issue[];
  details: Details;
};

const NUMBERS: ReadonlySet<HeaderField | LineField> = new Set([
  "fobTotalUsd",
  "freightUsd",
  "insuranceUsd",
  "cifTotalUsd",
  "quantity",
  "unitPriceUsd",
  "lineValueUsd",
  "netKg",
  "grossKg",
  "cartons",
]);
const CAPITALS: ReadonlySet<HeaderField | LineField> = new Set(["incoterm", "currency", "unit", "countryOfOrigin"]);

export const isNumberField = (field: HeaderField | LineField): boolean => NUMBERS.has(field);

export const FIELD_LABELS: Readonly<Record<HeaderField | LineField, string>> = {
  number: "invoice number",
  date: "invoice date",
  incoterm: "Incoterm",
  namedPlace: "named place",
  currency: "currency",
  fobTotalUsd: "FOB total",
  freightUsd: "freight",
  insuranceUsd: "insurance",
  cifTotalUsd: "CIF total",
  rawText: "description",
  quantity: "quantity",
  unit: "unit",
  unitPriceUsd: "unit price",
  lineValueUsd: "line value",
  countryOfOrigin: "country of origin",
  netKg: "net weight",
  grossKg: "gross weight",
  cartons: "cartons",
  cartonNos: "carton numbers",
};

// ---------- values ----------

/** The cell's number, or undefined when it is empty or not a number. */
export function num(cell: Cell): number | undefined {
  return typeof cell.value === "number" ? cell.value : undefined;
}

/** The cell's text, trimmed; "" when it is empty. */
export function text(cell: Cell): string {
  return cell.value === null ? "" : String(cell.value).trim();
}

export const isEdited = (cell: Cell): boolean => cell.value !== cell.read;

/** "1,234.50" → 1234.5. undefined for anything ambiguous, such as "1.234,50". */
export function parseNumber(typed: string): number | undefined {
  const t = typed.trim();
  if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(t)) return undefined;
  return Number(t.replace(/,/g, ""));
}

/** What the agent typed, as the cell keeps it. Text that is not a number stays, to be flagged. */
export function parseTyped(field: HeaderField | LineField, typed: string): Value {
  const t = typed.trim().replace(/\s+/g, " ");
  if (t === "") return null;
  if (isNumberField(field)) return parseNumber(t) ?? t;
  return CAPITALS.has(field) ? t.toUpperCase() : t;
}

/** A cell's value as its input shows it. Amounts get their cents, as on the invoice. */
export function shown(field: HeaderField | LineField, value: Value): string {
  if (value === null) return "";
  if (typeof value === "number" && field.endsWith("Usd") && Number.isInteger(value * 10)) return value.toFixed(2);
  return String(value);
}

/** "Pcs." → "PCS", the form ASYCUDA's Box 41 and the API take. */
export const unitCode = (unit: string): string => unit.toUpperCase().replace(/[\s.]/g, "");

/** A short name for a line from its own text: the words before the first comma, 40 letters at most. */
export function shortNameOf(rawText: string, lineNo: number): string {
  const first = rawText.trim().split(/[,;(]| - /)[0].trim() || rawText.trim();
  if (first === "") return `Line ${lineNo}`;
  if (first.length <= 40) return first;
  const cut = first.slice(0, 40);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 20 ? cut.lastIndexOf(" ") : 40).trimEnd()}…`;
}

// ---------- from the API's answer ----------

/** Checks done again here after each correction, so the API's own findings are not kept. */
const RECHECKED = new Set([
  "currency-not-usd",
  "missing-field",
  "no-lines",
  "value-not-on-page",
  "line-sum",
  "fob-sum",
  "cif-sum",
  "duplicate-line",
  "net-over-gross",
]);

function cells<K extends string>(fields: readonly K[], from: Record<K, { value: Value; source: SourceRef | null }>) {
  return Object.fromEntries(
    fields.map((f) => [f, { value: from[f].value, source: from[f].source, read: from[f].value }]),
  ) as Record<K, Cell>;
}

export function fromExtraction(x: Extraction, fileName: string, key: string): Uploaded {
  const numbers = x.lines.map((l) => l.lineNo);
  // Everything after this step names a line by its number, so the numbers must be usable.
  const usable = new Set(numbers).size === numbers.length && numbers.every((n) => Number.isInteger(n) && n >= 1);
  const renumbered: Issue[] = usable
    ? []
    : [
        {
          code: "renumbered",
          severity: "warning",
          message: `The line numbers on the invoice repeat or are not whole numbers, so the lines are numbered 1 to ${numbers.length} here.`,
          lineNo: null,
          field: null,
        },
      ];
  return {
    key,
    fileName,
    reader: x.reader,
    pages: x.pages.map(({ page, width, height }) => ({ page, width, height })),
    header: cells(HEADER_FIELDS, x.header),
    lines: x.lines.map((l, i) => ({ lineNo: usable ? l.lineNo : i + 1, row: l.row, cells: cells(LINE_FIELDS, l) })),
    notices: [...x.issues.filter((i) => !RECHECKED.has(i.code)), ...renumbered],
    details: EMPTY_DETAILS,
  };
}

// ---------- corrections ----------

export function withHeader(u: Uploaded, field: HeaderField, value: Value): Uploaded {
  return { ...u, header: { ...u.header, [field]: { ...u.header[field], value } } };
}

export function withLine(u: Uploaded, lineNo: number, field: LineField, value: Value): Uploaded {
  return {
    ...u,
    lines: u.lines.map((l) =>
      l.lineNo === lineNo ? { ...l, cells: { ...l.cells, [field]: { ...l.cells[field], value } } } : l,
    ),
  };
}

export function withNewLine(u: Uploaded): Uploaded {
  const lineNo = Math.max(0, ...u.lines.map((l) => l.lineNo)) + 1;
  const empty = Object.fromEntries(LINE_FIELDS.map((f) => [f, { value: null, source: null, read: null }]));
  return { ...u, lines: [...u.lines, { lineNo, cells: empty as Record<LineField, Cell> }] };
}

export function withoutLine(u: Uploaded, lineNo: number): Uploaded {
  return { ...u, lines: u.lines.filter((l) => l.lineNo !== lineNo) };
}

export function withDetail(u: Uploaded, key: DetailKey, value: string): Uploaded {
  return { ...u, details: { ...u.details, [key]: value } };
}

// ---------- checks on the values as they are now ----------
// The same checks, tolerances and wording as backend/app/extract/checks.py.

const NEEDED_IN_HEADER: [HeaderField, Issue["severity"]][] = [
  ["number", "warning"],
  ["date", "warning"],
  ["incoterm", "warning"],
  ["currency", "error"],
  ["fobTotalUsd", "error"],
];
const NEEDED_IN_LINE: [LineField, Issue["severity"]][] = [
  ["rawText", "error"],
  ["quantity", "error"],
  ["unit", "warning"],
  ["unitPriceUsd", "warning"],
  ["lineValueUsd", "error"],
];
const SHARED_BY_LINES: LineField[] = ["countryOfOrigin", "netKg", "grossKg", "cartons", "cartonNos"];

/** Room for the last bits of a float, far below the hundredth of a cent the checks work in. */
const HAIR = 1e-6;
const amount = (n: number) => groupWestern(n, 2);
const add = (values: number[]) => Math.round(values.reduce((a, b) => a + b, 0) * 1e6) / 1e6;

function missingIssue(cell: Cell, field: HeaderField | LineField, severity: Issue["severity"], line?: UploadedLine, more = ""): Issue {
  const unread = cell.read === null && (line === undefined || line.row !== undefined);
  const label = FIELD_LABELS[field];
  const say = (first: string, rest: string) =>
    line ? `Line ${line.lineNo}: ${first.toLowerCase()} ${rest}` : `${first} ${rest}`;
  const message = unread ? say("The", `${label} was not read. Check the document.`) : say("Enter", `the ${label}.`);
  return {
    code: "missing-field",
    severity,
    message: `${message}${more}`,
    lineNo: line?.lineNo ?? null,
    field,
  };
}

function missingIssues(u: Uploaded): Issue[] {
  const { header, lines } = u;
  const out = NEEDED_IN_HEADER.flatMap(([f, severity]) =>
    header[f].value === null ? [missingIssue(header[f], f, severity)] : [],
  );
  if (header.cifTotalUsd.value !== null) {
    for (const f of ["freightUsd", "insuranceUsd"] as const) {
      if (header[f].value === null) {
        out.push(missingIssue(header[f], f, "warning", undefined, " The CIF total could not be checked."));
      }
    }
  }
  if (lines.length === 0) {
    out.push({ code: "no-lines", severity: "error", message: "No line items were read from this document.", lineNo: null, field: null });
  }
  const shared = SHARED_BY_LINES.filter((f) => lines.some((l) => l.cells[f].value));
  const needed = [...NEEDED_IN_LINE, ...shared.map((f): [LineField, Issue["severity"]] => [f, "warning"])];
  for (const line of lines) {
    for (const [f, severity] of needed) {
      if (line.cells[f].value === null) out.push(missingIssue(line.cells[f], f, severity, line));
    }
  }
  return out;
}

/** Values the reader gave that are not on the page. One the agent changed is the agent's own. */
function offPageIssues(u: Uploaded): Issue[] {
  const check = (cell: Cell, field: HeaderField | LineField, lineNo: number | null): Issue[] =>
    cell.value === null || cell.source !== null || isEdited(cell)
      ? []
      : [
          {
            code: "value-not-on-page",
            severity: "warning",
            message: `${lineNo === null ? "The" : `Line ${lineNo}: the`} ${FIELD_LABELS[field]} was read but not found on the page. Check it by eye.`,
            lineNo,
            field,
          },
        ];
  return [
    ...HEADER_FIELDS.flatMap((f) => check(u.header[f], f, null)),
    ...u.lines.flatMap((l) => LINE_FIELDS.flatMap((f) => check(l.cells[f], f, l.lineNo))),
  ];
}

export type Sum = { printed: number; workedOut: number; agrees: boolean };

/** quantity x unit price against the line's value. undefined when one of them is missing. */
export function lineSum(line: UploadedLine): Sum | undefined {
  const [quantity, price, printed] = (["quantity", "unitPriceUsd", "lineValueUsd"] as const).map((f) => num(line.cells[f]));
  if (quantity === undefined || price === undefined || printed === undefined) return undefined;
  const workedOut = quantity * price;
  return { printed, workedOut, agrees: Math.abs(workedOut - printed) <= 0.01 + HAIR };
}

/** The sum of the lines against the FOB total. */
export function fobSum(u: Uploaded): Sum | undefined {
  const printed = num(u.header.fobTotalUsd);
  const values = u.lines.map((l) => num(l.cells.lineValueUsd));
  if (printed === undefined || values.length === 0 || !values.every((v) => v !== undefined)) return undefined;
  const workedOut = add(values);
  const tolerance = Math.max(0.01, 0.005 * values.length);
  return { printed, workedOut, agrees: Math.abs(workedOut - printed) <= tolerance + HAIR };
}

/** FOB + freight + insurance against the CIF total. */
export function cifSum(u: Uploaded): Sum | undefined {
  const [fob, freight, insurance, printed] = (["fobTotalUsd", "freightUsd", "insuranceUsd", "cifTotalUsd"] as const).map(
    (f) => num(u.header[f]),
  );
  if (fob === undefined || freight === undefined || insurance === undefined || printed === undefined) return undefined;
  const workedOut = add([fob, freight, insurance]);
  return { printed, workedOut, agrees: Math.abs(workedOut - printed) <= 0.01 + HAIR };
}

/** The lines + freight + insurance against the CIF total, for an invoice whose FOB total was not read. */
function linesCifSum(u: Uploaded): Sum | undefined {
  if (num(u.header.fobTotalUsd) !== undefined) return undefined;
  const values = u.lines.map((l) => num(l.cells.lineValueUsd));
  if (values.length === 0 || !values.every((v) => v !== undefined)) return undefined;
  return cifSum({ ...u, header: { ...u.header, fobTotalUsd: { ...u.header.fobTotalUsd, value: add(values) } } });
}

function sumIssues(u: Uploaded): Issue[] {
  const out: Issue[] = [];
  const flag = (code: string, message: string, field: string, lineNo: number | null = null) =>
    out.push({ code, severity: "error", message, lineNo, field });
  for (const line of u.lines) {
    const sum = lineSum(line);
    if (sum && !sum.agrees) {
      const { quantity, unitPriceUsd } = line.cells;
      flag(
        "line-sum",
        `Line ${line.lineNo}: ${quantity.value} x ${unitPriceUsd.value} is ${amount(sum.workedOut)}, but the document says ${amount(sum.printed)}.`,
        "lineValueUsd",
        line.lineNo,
      );
    }
  }
  const fob = fobSum(u);
  if (fob && !fob.agrees) {
    flag("fob-sum", `The lines add up to ${amount(fob.workedOut)}, but the FOB total is ${amount(fob.printed)}.`, "fobTotalUsd");
  }
  const cif = cifSum(u);
  if (cif && !cif.agrees) {
    flag(
      "cif-sum",
      `FOB, freight and insurance add up to ${amount(cif.workedOut)}, but the CIF total is ${amount(cif.printed)}.`,
      "cifTotalUsd",
    );
  }
  const direct = linesCifSum(u);
  // The lines may each be rounded by half a cent, as in fobSum.
  if (direct && Math.abs(direct.workedOut - direct.printed) > Math.max(0.01, 0.005 * u.lines.length) + HAIR) {
    flag(
      "cif-sum",
      `The lines, freight and insurance add up to ${amount(direct.workedOut)}, but the CIF total is ${amount(direct.printed)}.`,
      "cifTotalUsd",
    );
  }
  return out;
}

function duplicateIssues(u: Uploaded): Issue[] {
  const seen = new Map<string, number>();
  return u.lines.flatMap((l) => {
    const { rawText, quantity, unitPriceUsd, lineValueUsd } = l.cells;
    if (rawText.value === null) return [];
    const same = JSON.stringify([rawText, quantity, unitPriceUsd, lineValueUsd].map((c) => c.value));
    const first = seen.get(same);
    if (first === undefined) {
      seen.set(same, l.lineNo);
      return [];
    }
    const message = `Line ${l.lineNo} repeats line ${first}. Check it was not billed twice.`;
    return [{ code: "duplicate-line", severity: "warning" as const, message, lineNo: l.lineNo, field: null }];
  });
}

/** Net weight above gross: the two may be swapped. */
function weightIssues(u: Uploaded): Issue[] {
  return u.lines.flatMap((l) => {
    const net = num(l.cells.netKg);
    const gross = num(l.cells.grossKg);
    if (net === undefined || gross === undefined || net <= gross) return [];
    const message = `Line ${l.lineNo}: the net weight ${net} kg is more than the gross weight ${gross} kg. Check they are not swapped.`;
    return [{ code: "net-over-gross", severity: "warning" as const, message, lineNo: l.lineNo, field: "netKg" }];
  });
}

/**
 * What the API found that cannot be checked here. "wrong-column" needs the page's layout, so it
 * stands until the agent changes that value or removes the line: then the value is theirs.
 */
function standingNotices(u: Uploaded): Issue[] {
  return u.notices.filter((n) => {
    if (RECHECKED.has(n.code)) return false; // kept by an older version of the site
    if (n.code !== "wrong-column" || n.lineNo === null) return true;
    const line = u.lines.find((l) => l.lineNo === n.lineNo);
    if (!line) return false;
    const cell: Cell | undefined = line.cells[n.field as LineField];
    return cell === undefined || !isEdited(cell);
  });
}

/** Everything to look at, worked out again from the values as they are now. Errors first. */
export function issuesOf(u: Uploaded): Issue[] {
  const currency = text(u.header.currency);
  const foreign: Issue[] =
    currency !== "" && currency.toUpperCase() !== "USD"
      ? [
          {
            code: "currency-not-usd",
            severity: "error",
            message: `The invoice is in ${currency}, not USD. Its amounts are shown as printed.`,
            lineNo: null,
            field: "currency",
          },
        ]
      : [];
  const all = [
    ...standingNotices(u),
    ...foreign,
    ...missingIssues(u),
    ...offPageIssues(u),
    ...sumIssues(u),
    ...duplicateIssues(u),
    ...weightIssues(u),
  ];
  return [...all.filter((i) => i.severity === "error"), ...all.filter((i) => i.severity !== "error")];
}

// ---------- what the Bill of Entry still needs ----------
// The limits are those of backend/app/boe/models.py, so a request built here is not refused.

/** One thing to fill in or correct. id is its input's DOM id, to link to it. */
export type Problem = { id: string; label: string; message: string; kind: "missing" | "invalid" };

export const headerId = (field: HeaderField): string => `f-invoice-${field}`;
export const lineId = (lineNo: number, field: LineField): string => `f-line-${lineNo}-${field}`;
export const detailId = (key: DetailKey): string => `f-details-${key}`;
export const LINES_ID = "f-lines";

/** "f-line-3-netKg" → 3: the line to open before its input can be reached. */
export function lineOfId(id: string): number | undefined {
  const m = /^f-line-(\d+)-/.exec(id);
  return m ? Number(m[1]) : undefined;
}

const MAX_LINES = 500;
const MAX_USD = 1_000_000_000;
const INCOTERMS = ["EXW", "FCA", "FAS", "FOB", "CFR", "CPT", "CIF", "CIP", "DAP", "DPU", "DDP"];
export const COUNTRY = /^[A-Z]{2}$/;

const decimals = (n: number, places: number) => Math.abs(n * 10 ** places - Math.round(n * 10 ** places)) < 1e-4;

const money = (v: Value): string | undefined =>
  typeof v !== "number"
    ? "Enter an amount in US dollars, such as 1234.50."
    : v > MAX_USD || !decimals(v, 2)
      ? "Use at most two decimals."
      : undefined;
const positiveMoney = (v: Value) => money(v) ?? (v === 0 ? "This must be more than 0." : undefined);
const weight = (v: Value) =>
  typeof v !== "number" || v > 100_000_000 || !decimals(v, 3) ? "Enter kilograms, with at most three decimals." : undefined;
const longest = (max: number) => (v: Value) => (String(v).length > max ? `Use at most ${max} characters.` : undefined);

type Rule = { needed: string | null; check: (v: Value) => string | undefined };

/** needed: what to say while the value is empty, or null when it may stay empty. */
const HEADER_RULES: Record<HeaderField, Rule> = {
  number: { needed: "Enter the invoice number.", check: longest(40) },
  date: {
    needed: "Enter the invoice date.",
    check: (v) => (isIsoDate(String(v)) ? undefined : "Enter a date."),
  },
  incoterm: {
    needed: "Enter the Incoterm, such as CIF.",
    check: (v) => (INCOTERMS.includes(String(v).toUpperCase()) ? undefined : `Use one of ${INCOTERMS.join(", ")}.`),
  },
  namedPlace: { needed: null, check: longest(300) },
  currency: {
    needed: "Enter USD if the amounts are in US dollars.",
    check: (v) =>
      String(v).toUpperCase() === "USD"
        ? undefined
        : "ClearPath works in US dollars only. Change the amounts to US dollars, then enter USD here.",
  },
  fobTotalUsd: { needed: null, check: money },
  freightUsd: { needed: "Enter the freight. Enter 0 if the line values already include it.", check: money },
  insuranceUsd: { needed: "Enter the insurance. Enter 0 if the line values already include it.", check: money },
  cifTotalUsd: { needed: null, check: money },
};

const LINE_RULES: Record<LineField, Rule> = {
  rawText: { needed: "Enter the description.", check: longest(500) },
  quantity: {
    needed: "Enter the quantity.",
    check: (v) =>
      typeof v !== "number" || v <= 0 || v > 1_000_000_000 || !decimals(v, 3) ? "Enter a number above 0." : undefined,
  },
  unit: {
    needed: "Enter the unit, such as PCS.",
    check: (v) => (/^[A-Z]{1,6}$/.test(unitCode(String(v))) ? undefined : "Use up to 6 letters, such as PCS or KGS."),
  },
  unitPriceUsd: { needed: null, check: (v) => (typeof v === "number" ? undefined : "Enter a number, such as 14.85.") },
  lineValueUsd: { needed: "Enter the line value.", check: positiveMoney },
  countryOfOrigin: {
    needed: "Enter the country of origin.",
    check: (v) => (COUNTRY.test(String(v)) ? undefined : "Use the two-letter country code, such as CN."),
  },
  netKg: { needed: "Enter the net weight.", check: weight },
  grossKg: { needed: "Enter the gross weight.", check: weight },
  cartons: {
    needed: "Enter the number of packages.",
    check: (v) =>
      typeof v !== "number" || !Number.isInteger(v) || v > 1_000_000 ? "Enter a whole number of packages." : undefined,
  },
  cartonNos: { needed: null, check: longest(100) },
};

function cellProblem(rule: Rule, cell: Cell, id: string, label: string): Problem | undefined {
  if (cell.value === null) return rule.needed === null ? undefined : { id, label, message: rule.needed, kind: "missing" };
  const message = rule.check(cell.value);
  return message === undefined ? undefined : { id, label, message, kind: "invalid" };
}

const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

function linesProblem(u: Uploaded): Problem | undefined {
  const label = "Invoice lines";
  if (u.lines.length === 0) return { id: LINES_ID, label, message: "Add the invoice's lines.", kind: "missing" };
  if (u.lines.length > MAX_LINES) {
    return { id: LINES_ID, label, message: `The API takes at most ${MAX_LINES} lines.`, kind: "invalid" };
  }
  return undefined;
}

/** Everything the Bill of Entry still needs, in the order of the screen. Empty when it can be drafted. */
export function problemsOf(u: Uploaded): Problem[] {
  return [
    ...HEADER_FIELDS.map((f) => cellProblem(HEADER_RULES[f], u.header[f], headerId(f), capital(FIELD_LABELS[f]))),
    linesProblem(u),
    ...u.lines.flatMap((l) =>
      LINE_FIELDS.map((f) =>
        cellProblem(LINE_RULES[f], l.cells[f], lineId(l.lineNo, f), `Line ${l.lineNo} ${f === "cartons" ? "packages" : FIELD_LABELS[f]}`),
      ),
    ),
    ...DETAIL_KEYS.map((key): Problem | undefined => {
      const p = detailProblem(key, u.details);
      return p && { id: detailId(key), ...p };
    }),
  ].filter((p): p is Problem => p !== undefined);
}

const ok = (rule: Rule, cell: Cell) => cell.value !== null && rule.check(cell.value) === undefined;

/** Lines with text the HS model can read. */
export const classifiable = (u: Uploaded): boolean =>
  u.lines.length > 0 && u.lines.every((l) => ok(LINE_RULES.rawText, l.cells.rawText));

/** What taxes in taka are worked out from, or the names of what is still missing for them. */
export function taxMoney(u: Uploaded):
  | { exchangeRate: number; freightUsd: number; insuranceUsd: number }
  | { needs: string[] } {
  const exchangeRate = detailProblem("exchangeRate", u.details) ? undefined : parseNumber(u.details.exchangeRate);
  const amountOf = (f: "freightUsd" | "insuranceUsd") => (ok(HEADER_RULES[f], u.header[f]) ? num(u.header[f]) : undefined);
  const freightUsd = amountOf("freightUsd");
  const insuranceUsd = amountOf("insuranceUsd");
  const needs = [
    ok(HEADER_RULES.currency, u.header.currency) ? null : "the amounts in US dollars",
    exchangeRate === undefined ? "the exchange rate" : null,
    freightUsd === undefined ? "the freight" : null,
    insuranceUsd === undefined ? "the insurance" : null,
    u.lines.every((l) => ok(LINE_RULES.lineValueUsd, l.cells.lineValueUsd)) ? null : "every line's value",
  ].filter((n) => n !== null);
  if (needs.length > 0 || exchangeRate === undefined || freightUsd === undefined || insuranceUsd === undefined) return { needs };
  return { exchangeRate, freightUsd, insuranceUsd };
}

// ---------- from storage ----------

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

const isCell = (v: unknown): boolean =>
  isObject(v) && isValue(v.value) && isValue(v.read) && (v.source === null || isSource(v.source));

const isCells = (v: unknown, fields: readonly string[]): boolean => isObject(v) && fields.every((f) => isCell(v[f]));

/** A stored declaration, or null when it is not one this version can show. */
export function parseUploaded(v: unknown): Uploaded | null {
  if (!isObject(v) || typeof v.key !== "string" || typeof v.fileName !== "string" || !isReader(v.reader)) return null;
  const { header, lines, pages, notices, details } = v;
  const sound =
    isCells(header, HEADER_FIELDS) &&
    Array.isArray(lines) &&
    lines.every((l) => isObject(l) && Number.isInteger(l.lineNo) && isCells(l.cells, LINE_FIELDS)) &&
    Array.isArray(pages) &&
    pages.every((p) => isObject(p) && [p.page, p.width, p.height].every((n) => typeof n === "number")) &&
    Array.isArray(notices) &&
    notices.every(isIssue) &&
    isObject(details);
  if (!sound) return null;
  const kept = Object.fromEntries(
    DETAIL_KEYS.map((k) => [k, typeof details[k] === "string" ? details[k] : ""]),
  ) as Details;
  return { ...(v as Uploaded), details: kept };
}
