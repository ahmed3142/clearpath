// How each BSW / agency permit check reads on screen. Reads the permit checks (the API's,
// or the sample's) and the demo store's permitAction; invents nothing (no document numbers
// the data lacks).

import { lineName, type CurrentDeclaration } from "@/lib/current-declaration";
import { permitActionFor, resolveHs } from "@/lib/declaration";
import { consignment, type PermitCheck } from "@/lib/sample-data";
import type { PermitAction } from "@/lib/demo-store";

/**
 * blocking: missing and required, the one shipment-stalling block (stamp red)
 * confirm:  the source is uncertain ("check"), the agent confirms (carbon)
 * applied:  a missing permit the agent marked as received in this demo ("NOC received")
 * checked:  a "no permit found" check the agent confirmed (neutral; the store records it as "applied")
 * on-file:  already held (neutral)
 * none:     nothing to apply for
 */
export type PermitTone = "blocking" | "confirm" | "applied" | "checked" | "on-file" | "none";

export function permitTone(p: PermitCheck, action: PermitAction): PermitTone {
  // Received in this demo. The API then reports it "on file"; it still reads as received.
  if (action === "applied" && p.status !== "not required") return "applied";
  if (p.status === "missing") return p.confidence === "required" ? "blocking" : "confirm";
  if (p.status === "on file") return "on-file";
  if (p.confidence !== "check") return "none";
  return action === "applied" ? "checked" : "confirm";
}

const toneOrder: Record<PermitTone, number> = { blocking: 0, confirm: 1, applied: 2, checked: 3, "on-file": 4, none: 5 };

/**
 * Blocking first, then what needs confirming, then what is on file; stable within a tone.
 * Ordered by each check's tone before the demo's actions, so marking one as received changes
 * the row in place instead of moving it out from under the user's focus.
 */
export function sortedPermits(list: readonly PermitCheck[], permitAction: Record<string, PermitAction>): PermitCheck[] {
  const before = (p: PermitCheck): PermitTone =>
    permitActionFor(permitAction, p.id) === "applied" && p.status === "on file"
      ? p.confidence === "required"
        ? "blocking"
        : "confirm"
      : permitTone(p, undefined);
  return list
    .map((p, i) => ({ p, i, t: toneOrder[before(p)] }))
    .sort((a, b) => a.t - b.t || a.i - b.i)
    .map((x) => x.p);
}

/**
 * The reference for a permit the sample importer has on file, where the sample data has one. The data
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
    case "bsti-led-lamp":
      // From the check's own reason: "On file: the exporter's accredited-lab certificate to BDS IEC 62612:2015"
      return "Exporter's accredited-lab certificate to BDS IEC 62612:2015";
    default:
      return undefined;
  }
}

/**
 * "the Wi-Fi 6 router", "the Bluetooth earbuds and smartwatch": the lines a check covers, for a
 * sentence. An uploaded invoice can have long names and hundreds of lines, so there only one or
 * two are named and more are counted: "lines 1, 3 and 4", "all 12 lines".
 */
export function goodsOf(declaration: CurrentDeclaration, p: PermitCheck): string {
  if (declaration.kind === "upload") {
    // The importer's own documents, before any line has a code.
    if (p.lines.length === 0) return "this consignment";
    if (p.lines.length === declaration.lines.length && p.lines.length > 1) return `all ${p.lines.length} lines`;
    if (p.lines.length > 6) return `${p.lines.length} of the lines`;
    if (p.lines.length > 2) return `lines ${andList(p.lines.map(String))}`;
  }
  const names = p.lines.map((n, i) => {
    const name = lineName(declaration, n);
    // Mid-sentence, a common noun drops its capital ("Smartwatch" → "smartwatch"); "Bluetooth", "LED", "USB-C" keep theirs.
    return i > 0 && /^[A-Z][a-z]/.test(name) && !/^Bluetooth/.test(name) ? name[0].toLowerCase() + name.slice(1) : name;
  });
  return `the ${andList(names)}`;
}

/** ["a", "b", "c"] → "a, b and c" */
export function andList(names: string[]): string {
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export type TriggerLine = { lineNo: number; name: string; hs?: string };

/** The invoice lines that trigger a check, with each line's HS code once it is confirmed. None: the consignment itself. */
export function triggerLines(
  declaration: CurrentDeclaration,
  p: PermitCheck,
  hsPick: Record<string, string>,
): TriggerLine[] | "all" {
  if (p.lines.length === 0 || p.lines.length === declaration.lines.length) return "all";
  return p.lines.map((n) => {
    const cls = declaration.classifications.find((c) => c.lineNo === n);
    const hs = cls ? resolveHs(cls, hsPick) : undefined;
    return { lineNo: n, name: lineName(declaration, n), hs: hs?.confirmed ? hs.code : undefined };
  });
}

/** "2025-07-01" → "1 July 2025" */
export function longDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(y, m - 1, d)),
  );
}
