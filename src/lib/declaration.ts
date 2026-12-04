// Derived declaration state shared by the steps and the rail.

import type { LineItem } from "./sample-data";

export type HsResolution =
  | { code: string; confirmed: true; byAgent: boolean }
  | { code: undefined; confirmed: false; byAgent: false };

/**
 * The HS code a line carries right now. With no agent pick yet, a confident line
 * defaults to its top candidate; a line flagged needsConfirmation has no code until
 * the agent confirms one (it shows "Needs your confirmation").
 */
export function resolveHs(line: LineItem, hsPick: Record<string, string>): HsResolution {
  const picked = hsPick[line.id];
  if (picked) return { code: picked, confirmed: true, byAgent: true };
  if (!line.needsConfirmation) return { code: line.candidates[0].code, confirmed: true, byAgent: false };
  return { code: undefined, confirmed: false, byAgent: false };
}

export function allHsConfirmed(lines: LineItem[], hsPick: Record<string, string>): boolean {
  return lines.every((l) => resolveHs(l, hsPick).confirmed);
}
