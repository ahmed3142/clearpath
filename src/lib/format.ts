// Number formatting for every figure on screen. Pair with tabular figures (set globally).

const bdtFmt = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const usdFmt = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const pctFmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const kgFmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const fxFmt = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 4,
  maximumFractionDigits: 4,
});
const intFmt = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

/** Taka, Indian digit grouping, no decimals: bdt(1234567) → "৳ 12,34,567" */
export function bdt(n: number): string {
  return `৳ ${bdtFmt.format(Math.round(n))}`;
}

/** US dollars, two decimals: usd(22200) → "US$ 22,200.00" */
export function usd(n: number): string {
  return `US$ ${usdFmt.format(n)}`;
}

/** Percentage, up to two decimals: pct(64.25) → "64.25%", pct(10) → "10%" */
export function pct(n: number): string {
  return `${pctFmt.format(n)}%`;
}

/** Kilograms, up to two decimals: kg(1240.5) → "1,240.5 kg" */
export function kg(n: number): string {
  return `${kgFmt.format(n)} kg`;
}

/** Exchange rate, four decimals as SAD Box 23 prints it: fx(124.75) → "124.7500" */
export function fx(n: number): string {
  return fxFmt.format(n);
}

/** Plain count with Indian grouping: count(3000) → "3,000" */
export function count(n: number): string {
  return intFmt.format(n);
}
