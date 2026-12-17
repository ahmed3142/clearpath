// POST /v1/boe/draft: the request built from the declaration as the demo holds it, and the
// response turned into the types the screens already render (src/lib/sample-data.ts).

import { ApiError, postJson } from "@/lib/api/client";
import { API_PERMIT_ID, classificationFor, resolveHs, topCandidate } from "@/lib/declaration";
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

/** The code a line goes to the API with: the agent's pick, else the top suggestion as unconfirmed. */
function lineCode(lineNo: number, hsPick: Record<string, string>): { hsCode: string | null; hsConfirmed: boolean } {
  const cls = classificationFor(lineNo);
  if (!cls) return { hsCode: null, hsConfirmed: false };
  const res = resolveHs(cls, hsPick);
  return res.confirmed ? { hsCode: res.code, hsConfirmed: true } : { hsCode: topCandidate(cls).code, hsConfirmed: false };
}

/**
 * Documents on file: the importer's own, plus each permit the agent marked as received.
 * Only ids the API knows are sent, since it refuses an unknown one rather than guess.
 */
export function onFileIds(permitAction: Record<string, PermitAction>, knownRuleIds: ReadonlySet<string>): string[] {
  const received = Object.entries(permitAction)
    .filter(([, action]) => action === "applied")
    .map(([id]) => API_PERMIT_ID[id] ?? id)
    .filter((id) => knownRuleIds.has(id));
  return Array.from(new Set<string>([...HELD_DOCUMENTS, ...received])).sort();
}

export function boeRequest(
  hsPick: Record<string, string>,
  permitAction: Record<string, PermitAction>,
  knownRuleIds: ReadonlySet<string>,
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
    onFile: onFileIds(permitAction, knownRuleIds),
    lines: lineItems.map((line) => ({
      lineNo: line.lineNo,
      description: line.rawText,
      ...lineCode(line.lineNo, hsPick),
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

/** A Bill of Entry as the screens render it, from the API. */
export type LiveBoe = {
  draft: SadDraft;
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

function item(i: ItemOut): SadItem {
  return {
    itemNo: i.itemNo,
    lineNo: i.lineNo,
    boxes: i.boxes.map(field),
    taxes: i.taxes,
    taxTotal: i.taxTotal ?? 0,
    ...(i.noTaxReason ? { noTaxReason: i.noTaxReason } : {}),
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
const allObjects = (v: unknown): boolean => Array.isArray(v) && v.every(isObject);

/** Enough of the answer's shape to map it; a newer or broken API fails here, not mid-render. */
export function isBoeResponse(v: unknown): v is BoeResponse {
  if (!isObject(v) || !isObject(v.draft) || !isObject(v.permits)) return false;
  const { draft, permits } = v;
  return (
    ["header", "general", "accounting"].every((k) => allObjects(draft[k])) &&
    allObjects(draft.items) &&
    (draft.items as Record<string, unknown>[]).every((i) => allObjects(i.boxes) && allObjects(i.taxes)) &&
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
