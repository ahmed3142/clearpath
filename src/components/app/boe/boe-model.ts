// The Bill of Entry draft as the demo state sees it. Reads sadBoxes and validations from
// the sample data and adjusts only what the demo changes:
//   - Box 33 follows the agent's confirmed pick (resolveHs), never the module's preset;
//   - Box 47 follows that pick: verbatim from sadBoxes at the preset code, otherwise the
//     module's own dutyFor() stack for the picked candidate;
//   - the BTRC and LED checks follow permitAction and hsPick ("applied" in the store is the
//     demo's "NOC received" action).

import {
  allHsConfirmed,
  blockingPermits,
  classificationFor,
  lineByNo,
  permitsToCheck,
  resolveHs,
  topCandidate,
} from "@/lib/declaration";
import type { PermitAction } from "@/lib/demo-store";
import { bdt, pct } from "@/lib/format";
import {
  consignment,
  dutyFor,
  groupWestern,
  sadBoxes,
  validations,
  type HsCandidate,
  type SadField,
  type SadItem,
  type SadTaxRow,
  type ValidationCheck,
} from "@/lib/sample-data";

type HsPick = Record<string, string>;
type PermitActions = Record<string, PermitAction>;

/**
 * Amounts as sadBoxes writes them, i.e. as they are keyed into ASYCUDA World: western
 * grouping, two decimals, no currency sign ("2,208,422.00"). The rest of the UI uses
 * lakh grouping through src/lib/format.ts; the form deliberately matches the module.
 */
export function sadAmount(n: number): string {
  return groupWestern(n, 2);
}

/** "DECLARATION" → "Declaration". Abbreviations (CF, MOT, CPC, N/A) and mixed-case labels stay as printed. */
export function displayLabel(label: string): string {
  return /^[A-Z][A-Z ]{4,}$/.test(label) ? label[0] + label.slice(1).toLowerCase() : label;
}

/**
 * Boxes NBR's hardcopy prints with no label. The meaning comes from a secondary source
 * (each field's note says so), so the form shows it in a lighter tone.
 */
const UNLABELLED_MEANING: Record<string, string> = {
  "18": "Vessel and flag",
  "27": "Port of entry",
  "29": "Office of entry",
  "42": "Item price (USD)",
};

export function cellLabel(f: SadField): { text: string; printed: boolean } {
  if (f.label === "(no label printed)") return { text: UNLABELLED_MEANING[f.box] ?? "No printed label", printed: false };
  return { text: displayLabel(f.label), printed: true };
}

/** True when the field's value just repeats one of its parts (Box 28's "LC 1088…", Box 31's description). */
export function valueRepeatsPart(f: SadField): boolean {
  return (f.parts ?? []).some((p) => p.value !== "" && (f.value === p.value || f.value.endsWith(` ${p.value}`)));
}

export const GENERAL_BOXES = new Set(sadBoxes.general.map((f) => f.box));

export function generalField(box: string): SadField {
  const f = sadBoxes.general.find((x) => x.box === box);
  if (!f) throw new Error(`No general SAD box ${box}`);
  return f;
}

export function boxAnchor(box: string, lineNo?: number): string {
  return GENERAL_BOXES.has(box) ? `boe-box-${box}` : `boe-item-${lineNo ?? 1}-box-${box}`;
}

// ---------- items ----------

export type ItemHs =
  | { confirmed: true; code: string; candidate: HsCandidate; byAgent: boolean }
  | { confirmed: false; top: HsCandidate };

export type ItemView = {
  item: SadItem;
  shortName: string;
  hs: ItemHs;
  taxes: SadTaxRow[];
  taxTotal: number;
  /** Box 47 computed at the top candidate because the agent has not confirmed a code yet. */
  provisional: boolean;
  field(box: string): SadField | undefined;
};

function taxesFor(item: SadItem, candidate: HsCandidate): { taxes: SadTaxRow[]; taxTotal: number } {
  const printed = item.boxes.find((b) => b.box === "33")?.value;
  const line = lineByNo(item.lineNo);
  if (candidate.code === printed || !line) return { taxes: item.taxes, taxTotal: item.taxTotal };
  const d = dutyFor(line, candidate);
  const taxes: SadTaxRow[] = [
    { type: "CD", taxBase: d.avBdt, ratePct: d.rates.cd, amount: d.cd, mp: "" },
    { type: "RD", taxBase: d.avBdt, ratePct: d.rates.rd, amount: d.rd, mp: "" },
    { type: "SD", taxBase: d.sdBase, ratePct: d.rates.sd, amount: d.sd, mp: "" },
    { type: "VAT", taxBase: d.vatBase, ratePct: d.rates.vat, amount: d.vat, mp: "" },
    { type: "AT", taxBase: d.vatBase, ratePct: d.rates.at, amount: d.at, mp: "" },
    { type: "AIT", taxBase: d.avBdt, ratePct: d.rates.ait, amount: d.ait, mp: "" },
  ];
  return { taxes, taxTotal: d.totalTax };
}

export function itemViews(hsPick: HsPick): ItemView[] {
  return sadBoxes.items.map((item) => {
    const cls = classificationFor(item.lineNo);
    const res = cls ? resolveHs(cls, hsPick) : undefined;
    const top = cls ? topCandidate(cls) : undefined;
    const hs: ItemHs =
      res && res.confirmed
        ? { confirmed: true, code: res.code, candidate: res.candidate, byAgent: res.byAgent }
        : { confirmed: false, top: top as HsCandidate };
    const candidate = hs.confirmed ? hs.candidate : hs.top;
    const { taxes, taxTotal } = candidate ? taxesFor(item, candidate) : { taxes: item.taxes, taxTotal: item.taxTotal };
    return {
      item,
      shortName: lineByNo(item.lineNo)?.shortName ?? `Line ${item.lineNo}`,
      hs,
      taxes,
      taxTotal,
      provisional: !hs.confirmed,
      field: (box: string) => item.boxes.find((b) => b.box === box),
    };
  });
}

export function declarationTotal(items: ItemView[]): number {
  return items.reduce((n, i) => n + i.taxTotal, 0);
}

// ---------- checks ----------

/** pass / warn / fail from the data, plus "confirm": the agent still has to confirm an HS code. */
export type CheckKind = "fail" | "confirm" | "warn" | "pass";

export type CheckView = {
  id: string;
  title: string;
  kind: CheckKind;
  detail: string;
  lines: number[];
  sadBoxes: string[];
  source?: string;
  /** Where to fix it, for checks that block filing. */
  fix?: { href: string; label: string };
  /** Blocks "Ready to file". */
  blocking: boolean;
};

const order: Record<CheckKind, number> = { fail: 0, confirm: 1, warn: 2, pass: 3 };

function fromData(v: ValidationCheck): CheckView {
  return { ...v, kind: v.result, blocking: v.result === "fail" };
}

function ledCheck(v: ValidationCheck, hsPick: HsPick): CheckView {
  const lineNo = v.lines[0];
  const cls = classificationFor(lineNo);
  const line = lineByNo(lineNo);
  if (!cls || !line) return fromData(v);
  const res = resolveHs(cls, hsPick);
  const [first, second] = [...cls.candidates].sort((a, b) => a.rank - b.rank);
  const conf = first.confidence.toFixed(2);
  if (!res.confirmed) {
    return {
      ...fromData(v),
      kind: "confirm",
      title: `HS code for ${line.shortName} needs your confirmation`,
      detail: `${line.shortName} came in at ${conf} confidence. Confirm ${first.code} (TTI ${pct(first.ttiPct)}) or ${second.code} (TTI ${pct(second.ttiPct)}, ${bdt(second.deltaVsConfirmedBdt)} more tax) on the Classify step.`,
      fix: { href: "/app/declaration/classify/", label: "Go to Classify" },
      blocking: true,
    };
  }
  // The C&F agent is the user here; on screen "the agent" would read as an AI agent.
  const title = "Low-confidence HS line confirmed by you";
  if (res.code === cls.confirmedCode) {
    return { ...fromData(v), title, detail: v.detail.replace("The agent confirmed", "You confirmed") };
  }
  const delta = res.candidate.deltaVsConfirmedBdt;
  const preset = cls.candidates.find((c) => c.code === cls.confirmedCode);
  return {
    ...fromData(v),
    title,
    detail: `${line.shortName} came in at ${conf} confidence. You confirmed ${res.code} (TTI ${pct(res.candidate.ttiPct)}).${
      delta > 0 && preset ? ` That is ${bdt(delta)} more tax than ${preset.code} (TTI ${pct(preset.ttiPct)}).` : ""
    }`,
  };
}

function tariffCheck(v: ValidationCheck, hsPick: HsPick): CheckView {
  if (allHsConfirmed(hsPick)) return fromData(v);
  const pending = sadBoxes.items.flatMap((i) => {
    const cls = classificationFor(i.lineNo);
    return cls && !resolveHs(cls, hsPick).confirmed ? [lineByNo(i.lineNo)?.shortName ?? `Line ${i.lineNo}`] : [];
  });
  const confirmedCount = sadBoxes.items.length - pending.length;
  return {
    ...fromData(v),
    detail: `The ${confirmedCount} confirmed codes are all in the FY2026-27 Operative Tariff. ${pending.join(", ")} waits for your confirmation.`,
  };
}

function btrcCheck(v: ValidationCheck, permitAction: PermitActions): CheckView {
  if (blockingPermits(permitAction).length > 0) {
    return { ...fromData(v), fix: { href: "/app/declaration/permits/", label: "Back to BSW permits" } };
  }
  const stillToCheck = permitsToCheck(permitAction).length > 0;
  return {
    ...fromData(v),
    kind: stillToCheck ? "warn" : "pass",
    blocking: false,
    title: "BTRC import NOC for Wi-Fi routers marked as received",
    detail: `Marked as received in this demo. Customs takes the NOC through BSW: key its number into Box 44 before you file.${
      stillToCheck ? " The earbuds and smartwatches may need the same NOC: confirm." : ""
    }`,
  };
}

export function checkViews(hsPick: HsPick, permitAction: PermitActions): CheckView[] {
  return validations
    .map((v) => {
      switch (v.id) {
        case "btrc-noc-missing":
          return btrcCheck(v, permitAction);
        case "hs-low-confidence":
          return ledCheck(v, hsPick);
        case "hs-in-tariff":
          return tariffCheck(v, hsPick);
        default:
          return fromData(v);
      }
    })
    .map((c, i) => ({ c, i }))
    .sort((a, b) => order[a.c.kind] - order[b.c.kind] || a.i - b.i)
    .map((x) => x.c);
}

// ---------- plain text for ASYCUDA ----------

function fieldLines(f: SadField, prefix = "Box"): string[] {
  const out: string[] = [];
  const hasParts = (f.parts ?? []).some((p) => p.value !== "");
  const showValue = f.value !== "" && !valueRepeatsPart(f);
  if (!showValue && !hasParts) return out;
  out.push(`${prefix} ${f.box} ${cellLabel(f).text}${showValue ? `: ${f.value}` : ""}`);
  for (const p of f.parts ?? []) if (p.value !== "") out.push(`  ${p.label.replace(/:$/, "")}: ${p.value}`);
  return out;
}

/** The draft as a plain-text box list, in SAD order, for keying into ASYCUDA World. Blank boxes are left out. */
export function asycudaText(hsPick: HsPick): string {
  const items = itemViews(hsPick);
  const out: string[] = [
    `Bill of Entry draft, ${consignment.id}. ${sadBoxes.form}`,
    "Prepared with ClearPath (Round 1 prototype, sample data). Not filed.",
    "",
  ];
  for (const h of sadBoxes.header) {
    out.push(`${h.label}: ${h.value || "(assigned by ASYCUDA World on registration)"}`);
  }
  out.push("", "General segment");
  for (const f of sadBoxes.general) {
    if (f.box === "48" || f.box === "49") continue;
    out.push(...fieldLines(f));
  }
  for (const v of items) {
    out.push("", `Item ${v.item.itemNo} of ${items.length} (invoice line ${v.item.lineNo}, ${v.shortName})`);
    for (const f of v.item.boxes) {
      if (f.box === "33") {
        out.push(
          `Box 33 ${cellLabel(f).text}: ${v.hs.confirmed ? v.hs.code : "not confirmed yet, needs the agent's confirmation"}`,
        );
        continue;
      }
      out.push(...fieldLines(f));
    }
    out.push(`Box 47 Calculation of taxes${v.hs.confirmed ? "" : ` (provisional, at the top candidate ${v.hs.top.code})`}`);
    for (const t of v.taxes) {
      out.push(`  ${t.type}: tax base ${sadAmount(t.taxBase)}, rate ${pct(t.ratePct)}, amount ${sadAmount(t.amount)}`);
    }
    out.push(`  Total: ${sadAmount(v.taxTotal)}`);
  }
  out.push("");
  for (const box of ["48", "49"]) out.push(...fieldLines(generalField(box)));
  const provisional = items.some((i) => i.provisional);
  out.push("Box B Accounting details");
  for (const a of sadBoxes.accounting) {
    const value =
      a.label === "Total declaration BDT"
        ? `${sadAmount(declarationTotal(items))}${provisional ? " (provisional, until every HS code is confirmed)" : ""}`
        : a.value;
    if (value !== "") out.push(`  ${a.label}: ${value}`);
  }
  return out.join("\n");
}
