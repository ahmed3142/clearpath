// How each BSW / agency permit check reads on screen. Reads the sample data and the
// demo store's permitAction; invents nothing (no document numbers the data lacks).

import { classificationFor, lineByNo, resolveHs } from "@/lib/declaration";
import { consignment, lineItems, permits, type PermitCheck } from "@/lib/sample-data";
import type { PermitAction } from "@/lib/demo-store";

/**
 * blocking: missing and required, the one shipment-stalling block (stamp red)
 * confirm:  the source is uncertain ("check"), the agent confirms (carbon)
 * applied:  a missing permit the agent marked as applied on BSW in this demo
 * on-file:  already held (neutral)
 * none:     nothing to apply for
 */
export type PermitTone = "blocking" | "confirm" | "applied" | "on-file" | "none";

export function permitTone(p: PermitCheck, action: PermitAction): PermitTone {
  if (p.status === "missing") {
    if (action === "applied") return "applied";
    return p.confidence === "required" ? "blocking" : "confirm";
  }
  if (p.status === "on file") return "on-file";
  return p.confidence === "check" ? "confirm" : "none";
}

const toneOrder: Record<PermitTone, number> = { blocking: 0, confirm: 1, applied: 2, "on-file": 3, none: 4 };

/**
 * Blocking first, then what needs confirming, then what is on file; stable within a tone.
 * Ordered by each check's starting tone, so marking one as applied changes the row in place
 * instead of moving it out from under the user's focus.
 */
export const sortedPermits: PermitCheck[] = permits
  .map((p, i) => ({ p, i, t: toneOrder[permitTone(p, undefined)] }))
  .sort((a, b) => a.t - b.t || a.i - b.i)
  .map((x) => x.p);

/**
 * The reference for a permit that is on file, where the sample data has one. The data
 * holds numbers only for the IRC and the L/C; the BTRC enlistment and the BSTI
 * certificate are on file without a number, so they show what is held instead.
 */
export function onFileReference(p: PermitCheck): string | undefined {
  switch (p.id) {
    case "ccie-irc":
      return `IRC ${consignment.importer.irc}`;
    case "bank-lc-lca":
      return `L/C ${consignment.lc.number}, ${consignment.lc.bankName}`;
    case "bsti-led":
      // From the check's own reason: "On file: the exporter's accredited-lab certificate to BDS IEC 62612:2015"
      return "Exporter's accredited-lab certificate to BDS IEC 62612:2015";
    default:
      return undefined;
  }
}

export type TriggerLine = { lineNo: number; name: string; hs?: string };

/** The invoice lines that trigger a check, with each line's HS code once it is confirmed. */
export function triggerLines(p: PermitCheck, hsPick: Record<string, string>): TriggerLine[] | "all" {
  if (p.lines.length === lineItems.length) return "all";
  return p.lines.map((n) => {
    const cls = classificationFor(n);
    const hs = cls ? resolveHs(cls, hsPick) : undefined;
    return { lineNo: n, name: lineByNo(n)?.shortName ?? `Line ${n}`, hs: hs?.confirmed ? hs.code : undefined };
  });
}

/** "2025-07-01" → "1 July 2025" */
export function longDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(y, m - 1, d)),
  );
}
