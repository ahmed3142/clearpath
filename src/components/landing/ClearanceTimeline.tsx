import type { ReactNode } from "react";
import { bswFacts } from "@/lib/sample-data";
import { BODY_GAP, Cite, Section, SectionHeading } from "./primitives";

// Verified figures only (research/stats.md, research/bsw.md). Do not round or restate.
const TOTAL_DAYS = 13.2;
const BEFORE_FILING = 7.4;
const AFTER_FILING = 5.8;
const beforePct = (BEFORE_FILING / TOTAL_DAYS) * 100;

/** Chattogram, NBR TRS 2022 Figure IIC: importers and their C&F agents hold 75% of clearance time. */
const IMPORTER_SHARE = 75;

const DAY_TICKS = Array.from({ length: 14 }, (_, d) => d);

function day(n: number) {
  return `${(n / TOTAL_DAYS) * 100}%`;
}

const bswSince = new Date(`${bswFacts.mandatoryFrom}T00:00:00Z`).toLocaleDateString("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const figure = "display text-4xl leading-none sm:text-5xl md:text-6xl";
// The two timeline figures share one row, so on the narrowest phones (360px) they shrink a step.
const rowFigure = "display text-[clamp(1.75rem,9vw,2.25rem)] leading-none sm:text-5xl md:text-6xl";

function Fact({ value, children }: { value: ReactNode; children: ReactNode }) {
  return (
    <div className="border-t border-rule pt-6 md:border-t-0 md:border-l md:pt-0 md:pl-8 md:first:border-l-0 md:first:pl-0">
      <p className={`${figure} text-ink`}>{value}</p>
      <p className="mt-3 max-w-[28ch] text-base text-ink-2">{children}</p>
    </div>
  );
}

export function ClearanceTimeline() {
  return (
    <Section labelledBy="problem-title">
      <SectionHeading id="problem-title" title="Most of the wait at Chattogram comes before the Bill of Entry is filed" />

      {/* The drawn timeline: 13.2 days, split where the Bill of Entry is filed */}
      <figure className={BODY_GAP}>
        <figcaption className="mb-5 text-sm text-ink-2">
          Import clearance, NBR 2026
          <Cite id="trs-2026" />
          <span className="sr-only">
            : {TOTAL_DAYS} days, of which {BEFORE_FILING} pass before the Bill of Entry is filed and {AFTER_FILING} after.
          </span>
        </figcaption>

        <div aria-hidden="true" className="relative">
          <div className="flex items-end justify-between gap-4">
            <p className={`${rowFigure} whitespace-nowrap text-form-ink`}>{BEFORE_FILING} days</p>
            <p className={`${rowFigure} whitespace-nowrap text-right text-ink`}>{TOTAL_DAYS} days</p>
          </div>

          <div className="relative mt-5 h-10">
            <div className="absolute inset-y-0 left-0 bg-form" style={{ width: `${beforePct}%` }} />
            <div
              className="absolute inset-y-0 right-0 border border-rule-strong bg-[repeating-linear-gradient(135deg,rgb(23_32_51/0.10)_0_1px,transparent_1px_7px)]"
              style={{ width: `${100 - beforePct}%` }}
            />
            <div className="absolute -top-3 -bottom-3 w-0.5 bg-ink" style={{ left: `calc(${beforePct}% - 1px)` }} />
          </div>

          <div className="relative mt-2 h-7 border-t border-rule-strong">
            {DAY_TICKS.map((d) => (
              <span key={d} className="absolute top-0 h-1.5 w-px bg-rule-strong" style={{ left: day(d) }} />
            ))}
            {DAY_TICKS.filter((d) => d % 2 === 0).map((d) => (
              <span
                key={`l${d}`}
                className={`absolute top-2 text-xs text-ink-3 ${d === 0 ? "" : "-translate-x-1/2"}`}
                style={{ left: day(d) }}
              >
                {d}
              </span>
            ))}
          </div>
        </div>

        <div
          className="mt-4 grid gap-2 text-base sm:grid-cols-[var(--before)_1fr] sm:gap-0"
          style={{ ["--before" as string]: `${beforePct}%` }}
        >
          <p className="font-medium text-ink sm:pr-8">Before filing: where ClearPath works</p>
          <p className="text-ink-2 sm:pl-4">After filing: {AFTER_FILING} days</p>
        </div>
      </figure>

      <div className="mt-16 grid gap-8 md:mt-20 md:grid-cols-3 md:gap-8">
        <Fact value={`${IMPORTER_SHARE}%`}>
          Of clearance time sat with importers and their C&amp;F agents in 2022
          <Cite id="trs-2022" />
        </Fact>
        <Fact value={bswFacts.organisations}>
          Organisations&rsquo; permits on the Bangladesh Single Window since <span className="whitespace-nowrap">{bswSince}</span>
          <Cite id="bsw-2025" />
        </Fact>
        <Fact value="2,205">
          Import Bills of Entry a day at Chattogram, on average
          <Cite id={["fe-2026", "tbs-2026"]} />
        </Fact>
      </div>
    </Section>
  );
}
