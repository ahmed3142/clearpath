import type { ReactNode } from "react";
import type { LiveBoe } from "@/lib/api/boe";
import { boxNumber } from "@/lib/api/boe";
import { count, fx, noteText, usd } from "@/lib/format";
import { PACKAGES } from "@/lib/shipment-details";
import { num, parseNumber, shortNameOf, text, type Uploaded } from "@/lib/uploaded";

/** Goods named in Box 31 of the rail; the rest are counted. */
const NAMED = 6;

const two = (main: ReactNode, sub: ReactNode): ReactNode => (
  <>
    {main}
    {sub ? <span className="block text-xs font-normal text-ink-2">{sub}</span> : null}
  </>
);

/**
 * What an uploaded declaration puts in one of the rail's general boxes: the invoice's and the
 * agent's own values, and the API's for the two it works out (22 and 42). undefined when empty.
 */
export function uploadedValue(box: number, u: Uploaded, boe: LiveBoe | undefined): ReactNode | undefined {
  const d = u.details;
  const typed = (value: string, sub?: string) => (value.trim() ? two(value.trim(), sub) : undefined);
  switch (box) {
    case 1:
      return two("IM 4", "Commercial import for home use");
    case 2:
      return typed(d.exporterName);
    case 8:
      return typed(d.importerName, d.importerBin.trim() && `BIN ${d.importerBin.trim()}`);
    case 14:
      return typed(d.agentName, d.agentAin.trim() && `AIN ${d.agentAin.trim()}`);
    case 15:
      return boe?.draft.general.find((f) => f.box === "15")?.value || typed(d.exporterCountry.toUpperCase());
    case 22: {
      const value = boe?.draft.general.find((f) => f.box === "22")?.value;
      return value ? two(value, [text(u.header.incoterm), text(u.header.namedPlace)].filter(Boolean).join(" ")) : undefined;
    }
    case 23: {
      const rate = parseNumber(d.exchangeRate);
      const source = [d.exchangeRateSource.trim(), d.exchangeRateDate && noteText(d.exchangeRateDate)];
      return rate === undefined ? undefined : two(fx(rate), source.filter(Boolean).join(", "));
    }
    case 31: {
      if (u.lines.length === 0) return undefined;
      const names = u.lines.slice(0, NAMED).map((l) => shortNameOf(text(l.cells.rawText), l.lineNo));
      const more = u.lines.length - names.length;
      const packages = parseNumber(d.packages);
      const kind = PACKAGES.find((p) => p.value === d.packageCode)?.kind ?? "packages";
      return two(
        `${u.lines.length} ${u.lines.length === 1 ? "item" : "items"}${packages === undefined ? "" : `, ${count(packages)} ${kind}`}`,
        names.join(" · ") + (more > 0 ? ` and ${more} more` : ""),
      );
    }
    case 37:
      return typed(d.cpc);
    case 42: {
      if (!boe) return undefined;
      const cents = boe.draft.items.reduce((n, i) => n + Math.round(boxNumber(i.boxes, "42") * 100), 0);
      return two(usd(cents / 100), `across ${boe.draft.items.length} ${boe.draft.items.length === 1 ? "item" : "items"}, CIF`);
    }
    default:
      return undefined;
  }
}

/** The total the invoice prints, as its largest one: CIF, else FOB. For the list of declarations. */
export function printedTotal(u: Uploaded): number | undefined {
  return num(u.header.cifTotalUsd) ?? num(u.header.fobTotalUsd);
}
