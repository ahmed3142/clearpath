// The codes a line offers on the Classify step, from the API's suggestions or the sample's,
// plus a code the agent typed or confirmed that is in neither list.

import type { LiveBoe } from "@/lib/api/boe";
import type { HsOption } from "@/lib/api/hs";
import { lineByNo, type ClassifiedLine, type HsResolution } from "@/lib/declaration";
import { bdt } from "@/lib/format";
import { dutyFor } from "@/lib/sample-data";

export type CodeOption = HsOption & {
  /** More about the code, shown while it is chosen. */
  note?: string;
  /** The sample's made-up confidence. A code from the API never has one. */
  confidence?: number;
};

export function sampleOptions(cls: ClassifiedLine): CodeOption[] {
  return (cls.candidates ?? []).map((c) => ({
    code: c.code,
    description: c.description,
    ...(c.context ? { context: c.context } : {}),
    rates: c.rates,
    ttiPct: c.ttiPct,
    reason: c.reason,
    taxBdt: c.taxIfChosenBdt,
    ...(c.note ? { note: c.note } : {}),
    confidence: c.confidence,
  }));
}

/** The suggestions, then the code the agent typed, then the confirmed code, each only once. */
export function withOwnCodes(
  suggested: readonly CodeOption[],
  typed: CodeOption | undefined,
  confirmed: CodeOption | undefined,
): CodeOption[] {
  const list = [...suggested];
  for (const own of [typed, confirmed]) if (own && !list.some((o) => o.code === own.code)) list.push(own);
  return list;
}

/**
 * The line's confirmed code as an option, for when the suggestions do not include it. Its tax
 * is the API's, from the Bill of Entry draft, or on the sample the code's own rates.
 */
export function confirmedOption(
  hs: HsResolution,
  lineNo: number,
  live: boolean,
  boe?: LiveBoe,
): CodeOption | undefined {
  if (!hs.confirmed || !hs.info) return undefined;
  const { code, description, context, rates, ttiPct, manualReason } = hs.info;
  const item = boe?.draft.items.find((i) => i.lineNo === lineNo && i.hsCode === code && !i.noTaxReason);
  const line = live ? undefined : lineByNo(lineNo);
  const taxBdt = live ? item?.taxTotal : line && rates ? dutyFor(line, { code, rates }).totalTax : undefined;
  return {
    code,
    description,
    ...(context ? { context } : {}),
    rates,
    ttiPct,
    ...(manualReason ? { manualReason } : {}),
    reason: "You confirmed this code. It is not one of the codes suggested here.",
    ...(taxBdt === undefined ? {} : { taxBdt }),
  };
}

/**
 * The closest heading above a code that says what it is. "Lithium" means nothing without
 * "Primary cells and primary batteries", and "Other" can sit under another "Other".
 */
export function nearestHeading(context: string | undefined): string | undefined {
  const headings = (context ?? "").split(" > ").filter((h) => h !== "");
  return headings.findLast((h) => !/^other[:;.]?$/i.test(h.trim())) ?? headings.at(-1);
}

type PricedOption = CodeOption & { taxBdt: number };
export type TaxSpread = { low: PricedOption; high: PricedOption };

const isPriced = (o: CodeOption): o is PricedOption => o.taxBdt !== undefined;

/** The least and the most tax the line's codes would put on it, or undefined when they agree. */
export function taxSpread(options: readonly CodeOption[]): TaxSpread | undefined {
  const priced = options.filter(isPriced);
  if (priced.length < 2) return undefined;
  const low = priced.reduce((a, b) => (b.taxBdt < a.taxBdt ? b : a));
  const high = priced.reduce((a, b) => (b.taxBdt > a.taxBdt ? b : a));
  return high.taxBdt > low.taxBdt ? { low, high } : undefined;
}

/**
 * The two codes that show how much the choice is worth. Before the agent confirms one, the least
 * and the most taxed: which of them is right is not known. After, the agent's own code against
 * the most taxed, or the least when theirs is the most. undefined when there is nothing to compare.
 */
export function codeCost(options: readonly CodeOption[], confirmed?: string): TaxSpread | undefined {
  const spread = taxSpread(options);
  if (!spread || confirmed === undefined) return spread;
  const own = options.filter(isPriced).find((o) => o.code === confirmed);
  if (!own) return undefined;
  return own.taxBdt < spread.high.taxBdt ? { low: own, high: spread.high } : { low: spread.low, high: own };
}

export function costSentence({ low, high }: TaxSpread, confirmed?: string): string {
  const extra = bdt(high.taxBdt - low.taxBdt);
  if (confirmed === undefined) {
    return `Declared as ${high.code}, these goods carry ${extra} more tax than as ${low.code}.`;
  }
  return confirmed === high.code
    ? `You confirmed ${high.code}. These goods now carry ${extra} more tax than as ${low.code}.`
    : `You confirmed ${low.code}. Declared as ${high.code}, the same goods would have carried ${extra} more tax.`;
}
