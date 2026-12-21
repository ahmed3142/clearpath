import { topCandidate, type HsResolution } from "@/lib/declaration";
import { bdt, count, pct } from "@/lib/format";
import type { HsCandidate, LineClassification, LineItem } from "@/lib/sample-data";
import { Explain } from "@/components/app/Explain";
import { cx } from "@/lib/cx";
import { costSentence, nearestHeading, type CodeOption, type TaxSpread } from "./classify-options";

// Short names for the two readings of the LED line. The official First Schedule text sits
// in the candidate rows below; 9405.11.00 alone reads "Designed for use solely with LED
// light sources", which only makes sense under its heading (ceiling and wall fittings).
const SHORT: Record<string, string> = {
  "8539.52.00": "LED lamp",
  "9405.11.00": "LED ceiling or wall fitting",
};

function shortName(c: HsCandidate): string {
  return SHORT[c.code] ?? c.description;
}

// Line-specific copy, keyed by the costly code: why the invoice text invites that reading,
// and what document settles it. A line without an entry falls back to the candidate's
// own reason and no check hint.
const READING: Record<string, { why: (costly: HsCandidate, likely: HsCandidate) => string; check: string }> = {
  "9405.11.00": {
    why: (costly, likely) =>
      `The invoice adds “ceiling lamp use”, which can be read as a ceiling light fitting. Fittings fall under heading 94.05 and carry ${pct(costly.rates.sd)} SD${likely.rates.sd === 0 ? "; LED lamps carry none" : ""}.`,
    check:
      "Check the supplier’s spec sheet before you confirm. A bulb with an E27 cap and no housing is a lamp. A unit built into a ceiling fitting is a fitting.",
  },
};

/** For the sample's low-confidence line: what the costliest plausible misreading would add in tax. */
export function WrongCodeCost({ cls, line, hs }: { cls: LineClassification; line: LineItem; hs: HsResolution }) {
  const likely = topCandidate(cls);
  const costly = cls.candidates.reduce((a, b) => (b.taxIfChosenBdt > a.taxIfChosenBdt ? b : a));
  if (costly.code === likely.code) return null;

  const reading = READING[costly.code];
  return (
    <CostPanel
      title="Cost of the wrong code"
      why={`${count(line.quantity)} ${line.shortName}. ${reading ? reading.why(costly, likely) : costly.reason}`}
      rows={[likely, costly].map((c) => ({ code: c.code, name: shortName(c), ttiPct: c.ttiPct, taxBdt: c.taxIfChosenBdt }))}
      check={hs.confirmed ? undefined : reading?.check}
    />
  );
}

/** "Other" says nothing by itself, so it is named with the heading it sits under. */
function wording({ description, context }: CodeOption): string {
  const heading = /^other[:;.]?$/i.test(description.trim()) ? nearestHeading(context) : undefined;
  return heading ? `Other, under: ${heading}` : description;
}

/**
 * The same comparison for the API's codes, on any line. Which of them is right is not known here, and
 * the more taxed one often is, so the heading does not call either wrong.
 */
export function CodeCost({ cost, confirmed }: { cost: TaxSpread; confirmed?: string }) {
  return (
    <CostPanel
      title="Tax by code"
      why="The same goods at two of these codes. The tariff’s wording decides which is right, not the tax."
      rows={[cost.low, cost.high].map((o) => ({ code: o.code, name: wording(o), ttiPct: o.ttiPct, taxBdt: o.taxBdt }))}
      check={confirmed === undefined ? undefined : costSentence(cost, confirmed)}
    />
  );
}

type CostRow = { code: string; name: string; ttiPct: number | null; taxBdt: number };

/** Two codes on one taka scale (a meter list), the tax figure at each bar end, then the difference. */
function CostPanel({
  title,
  why,
  rows,
  check,
}: {
  title: string;
  why: string;
  rows: CostRow[];
  check?: string;
}) {
  const max = Math.max(...rows.map((r) => r.taxBdt));
  const min = Math.min(...rows.map((r) => r.taxBdt));
  const grid = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 @lg:grid-cols-[16rem_minmax(0,1fr)_8rem]";
  return (
    <div className="rounded-card bg-raised/60 px-4 py-3">
      <h3 className="text-sm font-medium text-ink">{title}</h3>
      <Explain>
        <p className="mt-0.5 max-w-[72ch] text-sm text-ink-2">
          {why}
          {check ? ` ${check}` : ""}
        </p>
      </Explain>

      <dl className="mt-2 grid gap-2">
        {rows.map((c) => (
          <div key={c.code} className={cx(grid, "gap-y-1.5")}>
            <dt className="min-w-0 text-sm leading-snug">
              <span className="block truncate" title={c.name}>
                <span className="font-medium text-ink tabular-nums">{c.code}</span>{" "}
                <span className="text-ink-2">{c.name}</span>
              </span>
            </dt>
            <dd className="col-span-2 row-start-2 flex h-2 items-center @lg:col-span-1 @lg:row-start-auto">
              <span
                aria-hidden="true"
                className={cx("h-2 rounded-r-[4px]", c.taxBdt === max ? "bg-ink" : "bg-ink-3/60")}
                style={{ width: `${(c.taxBdt / max) * 100}%` }}
              />
            </dd>
            <dd className="text-right text-sm text-ink tabular-nums">
              {bdt(c.taxBdt)}
              <span className="sr-only"> line tax</span>
              {c.ttiPct === null ? null : (
                <span className="block text-xs text-ink-2">TTI {pct(c.ttiPct)}</span>
              )}
            </dd>
          </div>
        ))}
        <div className={cx(grid, "items-baseline border-t border-rule-strong pt-2")}>
          <dt className="text-sm text-ink @lg:col-span-2">Difference</dt>
          <dd className="text-right text-xl whitespace-nowrap text-ink tabular-nums display-soft">+{bdt(max - min)}</dd>
        </div>
      </dl>
    </div>
  );
}
