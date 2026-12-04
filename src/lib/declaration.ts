// Derived declaration state shared by the steps and the rail. Reads only the
// precomputed sample data (src/lib/sample-data.ts); nothing is recalculated here.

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

export type HsResolution =
  | { code: string; confirmed: true; byAgent: boolean }
  | { code: undefined; confirmed: false; byAgent: false };

/**
 * The HS code a line carries right now (Review Focus 1). With no agent pick yet, a
 * line defaults to its top candidate; a needsReview line (the LED bulbs) has no code
 * until the agent picks one, even though the data module carries a confirmedCode for it.
 */
export function resolveHs(cls: LineClassification, hsPick: Record<string, string>): HsResolution {
  const picked = hsPick[lineKey(cls.lineNo)];
  if (picked) return { code: picked, confirmed: true, byAgent: true };
  if (!cls.needsReview) return { code: topCandidate(cls).code, confirmed: true, byAgent: false };
  return { code: undefined, confirmed: false, byAgent: false };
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
    const code = resolveHs(cls, hsPick).code ?? topCandidate(cls).code;
    totalTax += candidateFor(cls, code)?.deltaVsConfirmedBdt ?? 0;
  }
  return { totalTax, provisional: !allHsConfirmed(hsPick) };
}

/** Name for a permit in short UI text, e.g. "BTRC import NOC". */
export function permitName(p: PermitCheck): string {
  return p.document.startsWith("NOC") ? `${p.agencyShort} import NOC` : `${p.agencyShort} permit`;
}

/**
 * The single shipment-stalling block: a missing permit the source says is required.
 * Missing permits with confidence "check" are flagged to confirm, not stamped red.
 */
export function blockingPermits(permitAction: Record<string, "applied" | undefined>): PermitCheck[] {
  return permits.filter(
    (p) => p.status === "missing" && p.confidence === "required" && permitAction[p.id] !== "applied",
  );
}

export function permitsToCheck(permitAction: Record<string, "applied" | undefined>): PermitCheck[] {
  return permits.filter(
    (p) => p.status === "missing" && p.confidence === "check" && permitAction[p.id] !== "applied",
  );
}
