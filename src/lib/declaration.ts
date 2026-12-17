// Derived declaration state shared by the steps and the rail. Reads the precomputed sample
// data (src/lib/sample-data.ts), or a list the API gave; nothing is recalculated here.

import {
  dutyTotals,
  hsCandidates,
  lineItems,
  permits,
  type HsCandidate,
  type LineClassification,
  type LineItem,
  type PermitCheck,
} from "./sample-data";

/** Key for a line in the demo store (hsPick): the invoice line number as a string. */
export function lineKey(lineNo: number): string {
  return String(lineNo);
}

export function lineByNo(lineNo: number): LineItem | undefined {
  return lineItems.find((l) => l.lineNo === lineNo);
}

export function classificationFor(lineNo: number): LineClassification | undefined {
  return hsCandidates.find((c) => c.lineNo === lineNo);
}

/** The rank-1 suggestion for a line. */
export function topCandidate(cls: LineClassification): HsCandidate {
  return cls.candidates.find((c) => c.rank === 1) ?? cls.candidates[0];
}

export function candidateFor(cls: LineClassification, code: string): HsCandidate | undefined {
  return cls.candidates.find((c) => c.code === code);
}

/**
 * The code a line starts the demo with: the agent's confirmed pick from the sample data,
 * except on a needsReview line (the LED bulbs, line 3). That line starts unconfirmed even
 * though the data module carries a confirmedCode for it; the agent confirms it in the demo.
 */
export function presetPick(cls: LineClassification): string | undefined {
  return cls.needsReview ? undefined : cls.confirmedCode;
}

/**
 * Starting value of the demo store's hsPick (Review Focus 1): lineKey → agent-confirmed
 * code for every line except needsReview lines. Here: lines 1, 2, 4, 5 and 6.
 */
export const DEFAULT_HS_PICK: Readonly<Record<string, string>> = Object.freeze(
  Object.fromEntries(
    hsCandidates.flatMap((cls) => {
      const code = presetPick(cls);
      return code ? [[lineKey(cls.lineNo), code]] : [];
    }),
  ),
);

/** True when key is a line's lineKey and code is one of that line's candidates. */
export function isKnownPick(key: string, code: string): boolean {
  const cls = hsCandidates.find((c) => lineKey(c.lineNo) === key);
  return cls !== undefined && candidateFor(cls, code) !== undefined;
}

export type HsResolution =
  | { code: string; confirmed: true; byAgent: boolean; candidate: HsCandidate }
  | { code: undefined; confirmed: false; byAgent: false; candidate: undefined };

/**
 * The HS code a line carries right now. hsPick normally holds DEFAULT_HS_PICK plus the
 * agent's picks; if a key is absent the line falls back to its presetPick, so a bare {}
 * behaves like the defaults. A needsReview line has no code until the agent picks one.
 * A code that is not one of the line's candidates does not count as confirmed.
 * byAgent is true when the code differs from the line's preset, i.e. the agent picked it
 * in this demo (always true for a needsReview line once confirmed).
 */
export function resolveHs(cls: LineClassification, hsPick: Record<string, string>): HsResolution {
  const preset = presetPick(cls);
  const code = hsPick[lineKey(cls.lineNo)] ?? preset;
  const candidate = code === undefined ? undefined : candidateFor(cls, code);
  if (!candidate) return { code: undefined, confirmed: false, byAgent: false, candidate: undefined };
  return { code: candidate.code, confirmed: true, byAgent: candidate.code !== preset, candidate };
}

export function allHsConfirmed(
  hsPick: Record<string, string>,
  classifications: LineClassification[] = hsCandidates,
): boolean {
  return classifications.every((c) => resolveHs(c, hsPick).confirmed);
}

/** Lines still waiting for the agent to confirm an HS code. */
export function unconfirmedLines(hsPick: Record<string, string>): LineItem[] {
  return hsCandidates
    .filter((c) => !resolveHs(c, hsPick).confirmed)
    .map((c) => lineByNo(c.lineNo))
    .filter((l): l is LineItem => l !== undefined);
}

/**
 * Total tax for the consignment at the codes picked so far: dutyTotals (at each line's
 * confirmed code) plus each picked candidate's precomputed deltaVsConfirmedBdt. A line
 * not yet confirmed counts at its top candidate, so the total is provisional until
 * every code is confirmed.
 */
export function consignmentTax(hsPick: Record<string, string>): { totalTax: number; provisional: boolean } {
  let totalTax: number = dutyTotals.totalTax;
  for (const cls of hsCandidates) {
    const candidate = resolveHs(cls, hsPick).candidate ?? topCandidate(cls);
    totalTax += candidate.deltaVsConfirmedBdt;
  }
  return { totalTax, provisional: !allHsConfirmed(hsPick) };
}

/** Name for a permit in short UI text, e.g. "BTRC import NOC". */
export function permitName(p: PermitCheck): string {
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

/**
 * The single shipment-stalling block: a missing permit the source says is required.
 * Missing permits with confidence "check" are flagged to confirm, not stamped red.
 */
export function blockingPermits(
  permitAction: Record<string, "applied" | undefined>,
  list: readonly PermitCheck[] = permits,
): PermitCheck[] {
  return list.filter(
    (p) =>
      p.status === "missing" && p.confidence === "required" && permitActionFor(permitAction, p.id) !== "applied",
  );
}

export function permitsToCheck(
  permitAction: Record<string, "applied" | undefined>,
  list: readonly PermitCheck[] = permits,
): PermitCheck[] {
  return list.filter(
    (p) => p.status === "missing" && p.confidence === "check" && permitActionFor(permitAction, p.id) !== "applied",
  );
}
