// Derived declaration state shared by the steps and the rail: confirmed codes and permits.
// Nothing is recalculated here. The lines come from the caller (src/lib/current-declaration.ts);
// only the sample's lines have candidates and preset codes in src/lib/sample-data.ts.

import { apiBase } from "./api/client";
import {
  hsCandidates,
  lineItems,
  type HsCandidate,
  type LineClassification,
  type LineItem,
  type PermitCheck,
  type TaxRates,
} from "./sample-data";

/** Key for a line in the demo store (hsPick): the invoice line number as a string. */
export function lineKey(lineNo: number): string {
  return String(lineNo);
}

export function lineByNo(lineNo: number): LineItem | undefined {
  return lineItems.find((l) => l.lineNo === lineNo);
}

/** NBR's dotted 8-digit format, as in the First Schedule. */
export const HS_CODE = /^[0-9]{4}\.[0-9]{2}\.[0-9]{2}$/;

/** What the screens show about a code, whether it came from the sample or from the API. */
export type HsCodeInfo = {
  code: string;
  description: string;
  /** The headings above it, for lines that read only "Other". */
  context?: string;
  /** null when the duty is not a percentage; manualReason then says why. */
  rates: TaxRates | null;
  ttiPct: number | null;
  manualReason?: string;
};

/**
 * lineKey → what is known about the code picked for that line. A code from the API may not be
 * in the sample, so the store keeps its wording and rates next to the pick.
 */
export type HsInfo = Readonly<Record<string, HsCodeInfo | undefined>>;

const RATE_KEYS = ["cd", "sd", "vat", "ait", "rd", "at"] as const;

/** One code's facts and nothing else, or undefined if v (from storage, say) does not hold them. */
export function toCodeInfo(v: unknown): HsCodeInfo | undefined {
  if (typeof v !== "object" || v === null) return undefined;
  const { code, description, context, rates, ttiPct, manualReason } = v as Record<string, unknown>;
  if (typeof code !== "string" || !HS_CODE.test(code) || typeof description !== "string") return undefined;
  const base = { code, description, ...(typeof context === "string" ? { context } : {}) };
  if (typeof manualReason === "string") return { ...base, rates: null, ttiPct: null, manualReason };
  if (typeof rates !== "object" || rates === null || typeof ttiPct !== "number") return undefined;
  const given = rates as Record<string, unknown>;
  if (!RATE_KEYS.every((k) => typeof given[k] === "number")) return undefined;
  return { ...base, rates: Object.fromEntries(RATE_KEYS.map((k) => [k, given[k]])) as unknown as TaxRates, ttiPct };
}

/** A line to classify. Only the sample's lines carry candidates and a preset of their own. */
export type ClassifiedLine = Pick<LineClassification, "lineNo"> & Partial<LineClassification>;

export function classificationFor(lineNo: number): LineClassification | undefined {
  return hsCandidates.find((c) => c.lineNo === lineNo);
}

/** The rank-1 suggestion for a line. */
export function topCandidate(cls: LineClassification): HsCandidate {
  return cls.candidates.find((c) => c.rank === 1) ?? cls.candidates[0];
}

export function candidateFor(cls: ClassifiedLine, code: string): HsCandidate | undefined {
  return cls.candidates?.find((c) => c.code === code);
}

/**
 * The code a line starts the demo with: the agent's confirmed pick from the sample data,
 * except on a needsReview line (the LED bulbs, line 3). That line starts unconfirmed even
 * though the data module carries a confirmedCode for it; the agent confirms it in the demo.
 *
 * When the site is connected to the API there are no presets: the codes on screen are the
 * model's suggestions, and only the agent confirms one.
 */
export function presetPick(cls: ClassifiedLine): string | undefined {
  return cls.needsReview || apiBase() ? undefined : cls.confirmedCode;
}

/**
 * Starting value of the demo store's hsPick (Review Focus 1): lineKey → agent-confirmed
 * code for every line except needsReview lines. Here: lines 1, 2, 4, 5 and 6. Empty when the
 * site is connected to the API (see presetPick).
 */
export const DEFAULT_HS_PICK: Readonly<Record<string, string>> = Object.freeze(
  Object.fromEntries(
    hsCandidates.flatMap((cls) => {
      const code = presetPick(cls);
      return code ? [[lineKey(cls.lineNo), code]] : [];
    }),
  ),
);

/** True when the pick can be shown: one of the line's sample candidates, or a code kept with its facts. */
export function isKnownPick(key: string, code: string, info?: HsCodeInfo): boolean {
  if (info?.code === code) return /^[1-9][0-9]*$/.test(key);
  const cls = hsCandidates.find((c) => lineKey(c.lineNo) === key);
  return cls !== undefined && candidateFor(cls, code) !== undefined;
}

export type HsResolution =
  | { code: string; confirmed: true; byAgent: boolean; candidate?: HsCandidate; info?: HsCodeInfo }
  | { code: undefined; confirmed: false; byAgent: false; candidate: undefined; info?: undefined };

/**
 * The HS code a line carries right now. hsPick normally holds DEFAULT_HS_PICK plus the
 * agent's picks; if a key is absent the line falls back to its presetPick, so a bare {}
 * behaves like the defaults. A needsReview line has no code until the agent picks one.
 * byAgent is true when the code differs from the line's preset, i.e. the agent picked it
 * in this demo (always true for a needsReview line once confirmed).
 *
 * candidate is the sample's entry for the code, absent for a code the sample does not have.
 * info is the code's wording and rates from either place. It needs the store's hsInfo for a
 * code from the API; without it, such a code is confirmed but nothing else is known of it.
 */
export function resolveHs(cls: ClassifiedLine, hsPick: Record<string, string>, hsInfo: HsInfo = {}): HsResolution {
  const preset = presetPick(cls);
  const key = lineKey(cls.lineNo);
  const code = hsPick[key] ?? preset;
  if (code === undefined) return { code: undefined, confirmed: false, byAgent: false, candidate: undefined };
  const candidate = candidateFor(cls, code);
  const kept = hsInfo[key];
  return {
    code,
    confirmed: true,
    byAgent: code !== preset,
    candidate,
    info: kept?.code === code ? kept : candidate,
  };
}

export function allHsConfirmed(
  hsPick: Record<string, string>,
  classifications: readonly ClassifiedLine[],
): boolean {
  return classifications.length > 0 && classifications.every((c) => resolveHs(c, hsPick).confirmed);
}

/** Numbers of the lines still waiting for the agent to confirm an HS code. */
export function unconfirmedLines(
  hsPick: Record<string, string>,
  classifications: readonly ClassifiedLine[],
): number[] {
  return classifications.filter((c) => !resolveHs(c, hsPick).confirmed).map((c) => c.lineNo);
}

/** The documents an importer holds before any shipment: neither is a permit for the goods. */
const HELD_NAME: Readonly<Record<string, string>> = {
  "ccie-irc": "Import registration (IRC)",
  "bank-lc-lca": "L/C and LCA form",
};

/** Name for a permit in short UI text, e.g. "BTRC import NOC". */
export function permitName(p: PermitCheck): string {
  if (HELD_NAME[p.id]) return HELD_NAME[p.id];
  return p.document.startsWith("NOC") ? `${p.agencyShort} import NOC` : `${p.agencyShort} permit`;
}

/** Sample permit ids that the API's rules name differently, sample id to API id. */
export const API_PERMIT_ID: Readonly<Record<string, string>> = {
  "btrc-noc-router": "btrc-noc-radio",
  "bsti-led": "bsti-led-lamp",
};

const SAMPLE_PERMIT_ID: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(API_PERMIT_ID).map(([sample, api]) => [api, sample]),
);

/**
 * What the agent did about a permit, under either of its ids. A permit marked as received on
 * the API's list still reads as received if the screens fall back to the sample, and back.
 */
export function permitActionFor(
  permitAction: Record<string, "applied" | undefined>,
  id: string,
): "applied" | undefined {
  const other = API_PERMIT_ID[id] ?? SAMPLE_PERMIT_ID[id];
  return permitAction[id] ?? (other === undefined ? undefined : permitAction[other]);
}

/** Documents that cover the importer or the whole consignment, whichever goods are in it. */
const HOLDS_FOR_ANY_GOODS: ReadonlySet<string> = new Set(["ccie-irc", "bank-lc-lca", "btrc-enlistment"]);

/** The API's id of the document a check is about. It lists doubtful lines apart, as "<id>-confirm". */
function documentId(checkId: string): string {
  return (API_PERMIT_ID[checkId] ?? checkId).replace(/-confirm$/, "");
}

/** Every line the checks for this check's document cover. The API takes a mark on one as a mark on all. */
export function linesOfDocument(list: readonly PermitCheck[], checkId: string): number[] {
  const id = documentId(checkId);
  return Array.from(new Set(list.filter((p) => documentId(p.id) === id).flatMap((p) => p.lines)));
}

/** permitId → the goods the agent marked it for: lineKey → the line's description at the time. */
export type PermitGoods = Readonly<Record<string, Readonly<Record<string, string>> | undefined>>;

/**
 * The marks that no longer stand: a permit on file for some goods says nothing about others. A
 * mark falls once its document covers a line that was not there, or read differently, when the
 * agent made it.
 */
export function staleMarks(
  permitAction: Record<string, "applied" | undefined>,
  permitGoods: PermitGoods,
  list: readonly PermitCheck[],
  lines: readonly { lineNo: number; rawText: string }[],
): string[] {
  const now = new Map(lines.map((l) => [l.lineNo, l.rawText]));
  return Object.keys(permitAction).filter(
    (id) =>
      !HOLDS_FOR_ANY_GOODS.has(documentId(id)) &&
      linesOfDocument(list, id).some((no) => now.get(no) !== permitGoods[id]?.[lineKey(no)]),
  );
}

/**
 * The single shipment-stalling block: a missing permit the source says is required.
 * Missing permits with confidence "check" are flagged to confirm, not stamped red.
 */
export function blockingPermits(
  permitAction: Record<string, "applied" | undefined>,
  list: readonly PermitCheck[],
): PermitCheck[] {
  return list.filter(
    (p) =>
      p.status === "missing" && p.confidence === "required" && permitActionFor(permitAction, p.id) !== "applied",
  );
}

export function permitsToCheck(
  permitAction: Record<string, "applied" | undefined>,
  list: readonly PermitCheck[],
): PermitCheck[] {
  return list.filter(
    (p) => p.status === "missing" && p.confidence === "check" && permitActionFor(permitAction, p.id) !== "applied",
  );
}
