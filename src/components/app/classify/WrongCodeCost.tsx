import { topCandidate, type HsResolution } from "@/lib/declaration";
import { bdt, count, pct } from "@/lib/format";
import type { HsCandidate, LineClassification, LineItem } from "@/lib/sample-data";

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

/**
 * For a low-confidence line: what the costliest plausible misreading would add in tax.
 * Two rows on one taka scale (a meter list), the tax figure at each bar end.
 */
export function WrongCodeCost({ cls, line, hs }: { cls: LineClassification; line: LineItem; hs: HsResolution }) {
  const likely = topCandidate(cls);
  const costly = cls.candidates.reduce((a, b) => (b.taxIfChosenBdt > a.taxIfChosenBdt ? b : a));
  if (costly.code === likely.code) return null;

  const extra = costly.taxIfChosenBdt - likely.taxIfChosenBdt;
  const max = Math.max(likely.taxIfChosenBdt, costly.taxIfChosenBdt);
  const rows = [likely, costly];
  const goods = `${count(line.quantity)} ${line.shortName}`;
  const reading = READING[costly.code];

  let verdict: string;
  if (hs.code === costly.code) {
    verdict = `You confirmed ${costly.code}. These ${goods} now carry ${bdt(extra)} more tax than as ${likely.code}.`;
  } else if (hs.confirmed) {
    verdict = `You confirmed ${hs.code}. Declared as ${costly.code}, the same ${goods} would have carried ${bdt(extra)} more tax.`;
  } else {
    verdict = `Declared as ${costly.code}, these ${goods} carry ${bdt(extra)} more tax.`;
  }

  return (
    <div className="rounded-[4px] border border-rule bg-paper px-3 py-3">
      <h3 className="text-sm font-medium text-ink">What the wrong code would cost</h3>
      <p className="mt-0.5 text-sm text-ink-2">{reading ? reading.why(costly, likely) : costly.reason}</p>

      <dl className="mt-3 grid gap-3">
        {rows.map((c) => (
          <div
            key={c.code}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 @lg:grid-cols-[15rem_minmax(0,1fr)_5.5rem]"
          >
            <dt className="min-w-0 text-sm leading-snug">
              <span className="block">
                <span className="font-medium text-ink">{c.code}</span> <span className="text-ink-2">{shortName(c)}</span>
              </span>
              <span className="block text-xs text-ink-2">TTI {pct(c.ttiPct)}</span>
            </dt>
            <dd className="col-span-2 row-start-2 flex h-2 items-center @lg:col-span-1 @lg:row-start-auto">
              <span
                aria-hidden="true"
                className={c === costly ? "h-2 rounded-r-[4px] bg-ink" : "h-2 rounded-r-[4px] bg-ink-3"}
                style={{ width: `${(c.taxIfChosenBdt / max) * 100}%` }}
              />
            </dd>
            <dd className="text-right text-sm font-medium text-ink tabular-nums">
              {bdt(c.taxIfChosenBdt)}
              <span className="sr-only"> tax on this line</span>
            </dd>
          </div>
        ))}
      </dl>

      <p className="mt-3 text-sm text-ink">{verdict}</p>
      {!hs.confirmed && reading ? <p className="mt-1 text-sm text-ink-2">{reading.check}</p> : null}
    </div>
  );
}
