// POST /v1/boe/draft: the request built from the declaration as the demo holds it, and the
// response turned into the types the screens already render (src/lib/sample-data.ts).

import { ApiError, postJson } from "@/lib/api/client";
import { API_PERMIT_ID, classificationFor, lineKey, resolveHs, topCandidate } from "@/lib/declaration";
import { binDigits, containersOf, hasLc, PACKAGES, type DetailKey } from "@/lib/shipment-details";
import { num, parseNumber, problemsOf, text, unitCode, type Uploaded } from "@/lib/uploaded";
import type { PermitAction } from "@/lib/demo-store";
import {
  consignment,
  lineItems,
  type CheckResult,
  type PermitCheck,
  type SadDraft,
  type SadField,
  type SadItem,
  type SadTaxType,
  type ValidationCheck,
} from "@/lib/sample-data";

export const BOE_PATH = "/v1/boe/draft";

/**
 * Documents the sample importer already holds, as the sample's permit checks have them:
 * the import registration, the L/C, the BTRC enlistment and the BSTI certificate.
 */
export const HELD_DOCUMENTS = ["ccie-irc", "bank-lc-lca", "btrc-enlistment", "bsti-led-lamp"] as const;

const MODE = { Sea: "sea", Air: "air", Road: "road", Rail: "rail" } as const;

export type BoeLineRequest = {
  lineNo: number;
  description: string;
  hsCode: string | null;
  hsConfirmed: boolean;
  quantity: number;
  unit: string;
  fobUsd: number;
  netKg: number;
  grossKg: number;
  packages: number;
  marks: string;
  origin: string;
};

export type BoeRequest = Record<string, unknown> & { lines: BoeLineRequest[]; onFile: string[] };

/** lineKey → the top code the API suggested for the line, if any. */
export type SuggestedCodes = Readonly<Record<string, string | undefined>>;

/**
 * The code a line goes to the API with: the agent's pick, else the top suggestion as
 * unconfirmed. The suggestion is the API's when it gave any, else the sample's.
 */
function lineCode(
  lineNo: number,
  hsPick: Record<string, string>,
  suggested?: SuggestedCodes,
): { hsCode: string | null; hsConfirmed: boolean } {
  const cls = classificationFor(lineNo);
  const hs = resolveHs(cls ?? { lineNo }, hsPick);
  if (hs.confirmed) return { hsCode: hs.code, hsConfirmed: true };
  const top = suggested ? suggested[lineKey(lineNo)] : cls && topCandidate(cls).code;
  return { hsCode: top ?? null, hsConfirmed: false };
}

/**
 * Documents on file: those the importer is known to hold, plus each permit the agent marked as
 * received. Only ids the API knows are sent, since it refuses an unknown one rather than guess.
 */
export function onFileIds(
  permitAction: Record<string, PermitAction>,
  knownRuleIds: ReadonlySet<string>,
  held: readonly string[],
): string[] {
  const received = Object.entries(permitAction)
    .filter(([, action]) => action === "applied")
    .map(([id]) => API_PERMIT_ID[id] ?? id)
    .filter((id) => knownRuleIds.has(id));
  return Array.from(new Set<string>([...held, ...received])).sort();
}

/** The request for the sample consignment. */
export function boeRequest(
  hsPick: Record<string, string>,
  permitAction: Record<string, PermitAction>,
  knownRuleIds: ReadonlySet<string>,
  suggested?: SuggestedCodes,
): BoeRequest {
  const c = consignment;
  return {
    reference: c.cfAgent.agentReference,
    officeCode: c.customsOffice.code,
    declarationType: c.declaration.type,
    cpc: `${c.declaration.cpcA} ${c.declaration.cpcB}`,
    importer: { name: c.importer.name, address: c.importer.address, bin: c.importer.bin },
    exporter: { name: c.exporter.name, address: c.exporter.address, country: c.exporter.country },
    agent: { name: c.cfAgent.name, address: c.cfAgent.address, ain: c.cfAgent.ain },
    transport: {
      mode: MODE[c.transport.mode],
      inlandMode: "road",
      vessel: `${c.transport.vessel} ${c.transport.voyage}`,
      flag: c.transport.vesselFlag,
      portOfEntry: c.transport.portOfDischarge.code,
      blNumber: c.transport.blNumber,
      manifest: c.transport.igmRotation,
      manifestLine: c.transport.igmLine,
      containers: [c.transport.container.number],
      packages: c.packages.count,
      packageCode: c.packages.code,
      packageKind: c.packages.kind,
      grossKg: c.grossKg,
    },
    invoice: {
      number: c.invoice.number,
      date: c.invoice.date,
      incoterm: c.invoice.incoterm,
      namedPlace: c.invoice.namedPlace,
      freightUsd: c.invoice.freightUsd,
      insuranceUsd: c.invoice.insuranceUsd,
      fobTotalUsd: c.invoice.fobTotalUsd,
      cifTotalUsd: c.invoice.cifTotalUsd,
    },
    lc: {
      number: c.lc.number,
      date: c.lc.date,
      amountUsd: c.lc.amountUsd,
      bankName: c.lc.bankName,
      branch: c.lc.branch,
    },
    exchangeRate: {
      usdBdt: c.exchangeRate.usdBdt,
      asOf: c.exchangeRate.asOf,
      source: "Bangladesh Bank's weighted average",
      isCustomsRate: c.exchangeRate.isCustomsRate,
    },
    paymentMode: "CASH",
    onFile: onFileIds(permitAction, knownRuleIds, HELD_DOCUMENTS),
    lines: lineItems.map((line) => ({
      lineNo: line.lineNo,
      description: line.rawText,
      ...lineCode(line.lineNo, hsPick, suggested),
      quantity: line.quantity,
      unit: line.unit,
      fobUsd: line.lineValueUsd,
      netKg: line.netKg,
      grossKg: line.grossKg,
      packages: line.cartons,
      marks: `${c.shippingMarks} C/NO. ${line.cartonNos}`,
      origin: line.countryOfOrigin,
    })),
  };
}

/**
 * The request for an uploaded invoice: what was read, what the agent corrected, and the
 * shipment details the agent typed. undefined while anything the API needs is missing. Nothing
 * is assumed: no document is on file until the agent marks it, and a box nobody filled stays
 * out, so the API leaves it blank.
 */
export function uploadedRequest(
  u: Uploaded,
  hsPick: Record<string, string>,
  permitAction: Record<string, PermitAction>,
  knownRuleIds: ReadonlySet<string>,
  suggested?: SuggestedCodes,
): BoeRequest | undefined {
  if (problemsOf(u).length > 0) return undefined;
  const detail = (key: DetailKey) => u.details[key].trim();
  const optional = (key: DetailKey) => detail(key) || null;
  const amount = (key: DetailKey) => parseNumber(detail(key)) ?? null;
  const country = (key: DetailKey) => optional(key)?.toUpperCase() ?? null;
  const cpc = detail("cpc").replace(/ /g, "");
  return {
    reference: detail("agentReference"),
    officeCode: detail("officeCode"),
    declarationType: "IM 4",
    cpc: cpc ? `${cpc.slice(0, 4)} ${cpc.slice(4)}` : null,
    importer: {
      name: detail("importerName"),
      address: detail("importerAddress"),
      bin: binDigits(detail("importerBin")),
    },
    exporter: {
      name: detail("exporterName"),
      address: detail("exporterAddress"),
      country: country("exporterCountry"),
    },
    agent: { name: detail("agentName"), address: detail("agentAddress"), ain: detail("agentAin") },
    transport: {
      mode: detail("transportMode"),
      inlandMode: optional("inlandMode"),
      vessel: detail("vessel"),
      flag: country("flag"),
      portOfEntry: detail("portOfEntry"),
      blNumber: detail("blNumber"),
      manifest: detail("manifest"),
      manifestLine: amount("manifestLine"),
      containers: containersOf(detail("containers")),
      packages: amount("packages"),
      packageCode: detail("packageCode"),
      packageKind: PACKAGES.find((p) => p.value === detail("packageCode"))?.kind,
      grossKg: amount("grossKg"),
    },
    invoice: {
      number: text(u.header.number),
      date: text(u.header.date),
      incoterm: text(u.header.incoterm).toUpperCase(),
      namedPlace: text(u.header.namedPlace),
      freightUsd: num(u.header.freightUsd),
      insuranceUsd: num(u.header.insuranceUsd),
      fobTotalUsd: num(u.header.fobTotalUsd) ?? null,
      cifTotalUsd: num(u.header.cifTotalUsd) ?? null,
    },
    lc: hasLc(u.details)
      ? {
          number: detail("lcNumber"),
          date: optional("lcDate"),
          amountUsd: amount("lcAmount"),
          bankName: detail("lcBank"),
          branch: detail("lcBranch"),
        }
      : null,
    exchangeRate: {
      usdBdt: amount("exchangeRate"),
      asOf: detail("exchangeRateDate"),
      source: detail("exchangeRateSource"),
      isCustomsRate: detail("rateIsCustoms") === "yes",
    },
    paymentMode: detail("paymentMode"),
    onFile: onFileIds(permitAction, knownRuleIds, []),
    lines: u.lines.map(({ lineNo, cells }) => {
      const pick = resolveHs({ lineNo }, hsPick);
      return {
        lineNo,
        description: text(cells.rawText),
        hsCode: pick.code ?? suggested?.[lineKey(lineNo)] ?? null,
        hsConfirmed: pick.confirmed,
        // problemsOf found each of these present and valid.
        quantity: Number(cells.quantity.value),
        unit: unitCode(text(cells.unit)),
        fobUsd: Number(cells.lineValueUsd.value),
        netKg: Number(cells.netKg.value),
        grossKg: Number(cells.grossKg.value),
        packages: Number(cells.cartons.value),
        marks: [detail("shippingMarks"), text(cells.cartonNos) && `C/NO. ${text(cells.cartonNos)}`].filter(Boolean).join(" "),
        origin: text(cells.countryOfOrigin).toUpperCase(),
      };
    }),
  };
}

// ---------- response ----------

type BoxOut = {
  box: string;
  label: string;
  value: string;
  parts: { label: string; value: string }[];
  verified: boolean;
  note: string | null;
};

type ItemOut = {
  itemNo: number;
  lineNo: number;
  hsCode: string | null;
  provisional: boolean;
  boxes: BoxOut[];
  taxes: { type: SadTaxType; taxBase: number; ratePct: number; amount: number; mp: string }[];
  taxTotal: number | null;
  noTaxReason: string | null;
};

type CheckOut = {
  id: string;
  title: string;
  result: CheckResult;
  detail: string;
  lines: number[];
  sadBoxes: string[];
  source: string | null;
};

type PermitOut = {
  id: string;
  agencyShort: string;
  agencyFull: string;
  document: string;
  clpCode: string | null;
  clpCodeNote: string | null;
  lines: number[];
  reason: string;
  status: PermitCheck["status"];
  confidence: PermitCheck["confidence"];
  whereToApply: string;
  sources: string[];
  checkedOn: string | null;
  conditions: string[];
};

export type BoeResponse = {
  draft: {
    form: string;
    formSource: string;
    colourBand: string;
    header: BoxOut[];
    general: BoxOut[];
    items: ItemOut[];
    accounting: BoxOut[];
    notes: string[];
  };
  checks: CheckOut[];
  permits: { checks: PermitOut[]; rulesChecked: number; agenciesCovered: string[] };
  totalTaxBdt: number;
  provisional: boolean;
  readyToFile: boolean;
};

/** hsCode: the code the line was taxed at. Box 33 stays blank until the agent confirms it. */
export type LiveItem = SadItem & { hsCode: string | null };

/** A Bill of Entry as the screens render it, from the API. */
export type LiveBoe = {
  draft: SadDraft & { items: LiveItem[] };
  checks: ValidationCheck[];
  permits: PermitCheck[];
  rulesChecked: number;
  totalTax: number;
  provisional: boolean;
  readyToFile: boolean;
};

function field(b: BoxOut): SadField {
  return {
    box: b.box,
    label: b.label,
    value: b.value,
    verified: b.verified,
    ...(b.parts.length > 0 ? { parts: b.parts } : {}),
    ...(b.note ? { note: b.note } : {}),
  };
}

/** The amount a box holds, "17,527.50" as 17527.5; NaN when it holds none. */
export function boxNumber(boxes: readonly { box: string; value: string }[], box: string): number {
  const value = boxes.find((b) => b.box === box)?.value;
  return value ? Number(value.replace(/,/g, "")) : NaN;
}

function item(i: ItemOut): LiveItem {
  return {
    itemNo: i.itemNo,
    lineNo: i.lineNo,
    hsCode: i.hsCode,
    boxes: i.boxes.map(field),
    taxes: i.taxes,
    taxTotal: i.taxTotal ?? 0,
    ...(i.taxTotal === null ? { noTaxReason: i.noTaxReason || "The ClearPath API gave no reason" } : {}),
  };
}

function permit(p: PermitOut): PermitCheck {
  return {
    id: p.id,
    agencyShort: p.agencyShort,
    agencyFull: p.agencyFull,
    document: p.document,
    clpCode: p.clpCode,
    ...(p.clpCodeNote ? { clpCodeNote: p.clpCodeNote } : {}),
    lines: p.lines,
    reason: p.reason,
    status: p.status,
    confidence: p.confidence,
    whereToApply: p.whereToApply,
    sources: p.sources,
  };
}

export function toLiveBoe(r: BoeResponse): LiveBoe {
  return {
    draft: {
      form: r.draft.form,
      formSource: r.draft.formSource,
      colourBand: r.draft.colourBand,
      header: r.draft.header.map(field),
      general: r.draft.general.map(field),
      items: r.draft.items.map(item),
      accounting: r.draft.accounting.map(field),
      notes: r.draft.notes,
    },
    checks: r.checks.map(({ source, ...c }) => (source ? { ...c, source } : c)),
    permits: r.permits.checks.map(permit),
    rulesChecked: r.permits.rulesChecked,
    totalTax: r.totalTaxBdt,
    provisional: r.provisional,
    readyToFile: r.readyToFile,
  };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const allObjects = (v: unknown): v is Record<string, unknown>[] => Array.isArray(v) && v.every(isObject);

const TAX_TYPES: readonly SadTaxType[] = ["CD", "RD", "SD", "VAT", "AT", "AIT"];

/** Box 47 as the screens read it: no tax at all, or all six taxes, their total and the line's value. */
function isItem(i: Record<string, unknown>): boolean {
  const { boxes, taxes } = i;
  if (!allObjects(boxes) || !allObjects(taxes)) return false;
  if (i.taxTotal === null) return taxes.length === 0;
  return (
    typeof i.taxTotal === "number" &&
    typeof i.hsCode === "string" &&
    TAX_TYPES.every((type) => {
      const t = taxes.find((x) => x.type === type);
      return t !== undefined && [t.taxBase, t.ratePct, t.amount].every((n) => typeof n === "number");
    }) &&
    Number.isFinite(boxNumber(boxes as BoxOut[], "42"))
  );
}

/** Enough of the answer's shape to map it; a newer or broken API fails here, not mid-render. */
export function isBoeResponse(v: unknown): v is BoeResponse {
  if (!isObject(v) || !isObject(v.draft) || !isObject(v.permits)) return false;
  const { draft, permits } = v;
  return (
    ["header", "general", "accounting"].every((k) => allObjects(draft[k])) &&
    Number.isFinite(boxNumber(draft.general as BoxOut[], "23")) &&
    allObjects(draft.items) &&
    draft.items.length > 0 &&
    draft.items.every(isItem) &&
    Array.isArray(draft.notes) &&
    allObjects(v.checks) &&
    allObjects(permits.checks) &&
    typeof v.totalTaxBdt === "number" &&
    typeof v.provisional === "boolean" &&
    typeof v.readyToFile === "boolean"
  );
}

/** Ask the API for the draft. Every failure, a malformed answer included, is an ApiError. */
export async function fetchBoe(base: string, body: unknown, signal?: AbortSignal): Promise<LiveBoe> {
  const data = await postJson<unknown>(base, BOE_PATH, body, signal);
  if (!isBoeResponse(data)) throw new ApiError("The ClearPath API answered in an unexpected format.");
  return toLiveBoe(data);
}
