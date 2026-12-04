// Number formatting for every figure on screen. Pair with tabular figures (set globally).
//
// This file is the UI's single formatting API. Taka, dollars, kilograms and counts
// delegate to the verified data module's own formatters (src/lib/sample-data.ts), so a
// figure in a table reads exactly like the same figure in the module's prose
// ("৳7,65,082", "USD 70,684.00", "2,199.0 kg"). Negative amounts get a leading minus
// sign rather than the module's "৳-3,59,444".

import { formatBdt, formatKg, formatPct, formatUsd, groupLakh } from "./sample-data";

const MINUS = "−";

/** Taka, lakh grouping, whole taka: bdt(1234567) → "৳12,34,567"; bdt(-359444) → "−৳3,59,444" */
export function bdt(n: number): string {
  return n < 0 ? `${MINUS}${formatBdt(-n)}` : formatBdt(n);
}

/** US dollars, two decimals: usd(70684) → "USD 70,684.00" */
export function usd(n: number): string {
  return n < 0 ? `${MINUS}${formatUsd(-n)}` : formatUsd(n);
}

/**
 * Percentage with only the decimals it needs (max two): pct(64.25) → "64.25%",
 * pct(159.8) → "159.8%", pct(25) → "25%". Delegates to formatPct with a trimmed
 * decimal count, so rates read "25%" rather than formatPct's fixed "25.00%"; this
 * matches how the module's own prose writes them ("TTI 159.8%", "60% SD").
 */
export function pct(n: number): string {
  const r = Math.round(n * 100) / 100;
  const tenths = r * 10;
  const decimals = Math.abs(tenths - Math.round(tenths)) > 1e-9 ? 2 : Number.isInteger(r) ? 0 : 1;
  return formatPct(r, decimals);
}

/** Kilograms, one decimal: kg(1475) → "1,475.0 kg" */
export function kg(n: number): string {
  return formatKg(n);
}

const fxFmt = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 4,
  maximumFractionDigits: 4,
});

/** Exchange rate, four decimals as SAD Box 23 prints it: fx(124.75) → "124.7500" */
export function fx(n: number): string {
  return fxFmt.format(n);
}

/** Whole count, lakh grouping: count(3000) → "3,000"; count(100000) → "1,00,000" */
export function count(n: number): string {
  return n < 0 ? `${MINUS}${groupLakh(-n)}` : groupLakh(n);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * A data note as one line of UI text: ISO dates in the app's "4 Dec 2026" form and no
 * trailing period. noteText("…, checked 2026-12-04.") → "…, checked 4 Dec 2026"
 */
export function noteText(s: string): string {
  return s
    .replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (_, y, m, d) => `${Number(d)} ${MONTHS[Number(m) - 1]} ${y}`)
    .replace(/\.$/, "");
}
