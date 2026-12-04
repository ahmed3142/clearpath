import { bswFacts } from "@/lib/sample-data";
import { Cite, Container, SectionHeading } from "./primitives";

// Verified figures only (research/stats.md, research/bsw.md). Do not round or restate.
const TOTAL_DAYS = 13.2;
const BEFORE_FILING = 7.4;
const AFTER_FILING = 5.8;
const beforePct = (BEFORE_FILING / TOTAL_DAYS) * 100;

/** Chattogram, NBR TRS 2022 Figure IIC: who holds the clearance time. */
const SHARES = [
  { who: "Importers and their C&F agents", pct: 75, ours: true },
  { who: "Port authority", pct: 14 },
  { who: "Customs", pct: 8 },
  { who: "Other government agencies", pct: 2 },
  { who: "Shipping agent", pct: 1 },
];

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

export function ClearanceTimeline() {
  return (
    <section aria-labelledby="problem-title" className="scroll-mt-14 pt-20 pb-24 md:pt-28 md:pb-32">
      <Container>
        <SectionHeading
          id="problem-title"
          title="Most of the wait at Chattogram comes before the Bill of Entry is filed"
          lead="NBR times how long an import container takes to clear. The longest stretch is the paperwork on the importer’s side of the desk: invoices, permits and the declaration itself."
        />

        {/* The drawn timeline: 13.2 days, split where the Bill of Entry is filed */}
        <figure className="mt-12 md:mt-16">
          <figcaption className="mb-6 text-sm text-ink-2">
            Average clearance of a containerised import at Chattogram, NBR Time Release Study 2026
            <Cite id="trs-2026" />
            <span className="sr-only">
              : {TOTAL_DAYS} days, of which {BEFORE_FILING} pass before the Bill of Entry is filed and {AFTER_FILING} after.
            </span>
          </figcaption>

          <div aria-hidden="true" className="relative">
            {/* figures above the track */}
            <div className="flex items-end justify-between gap-4">
              <p className="text-[32px] leading-none font-medium tracking-[-0.02em] text-form-ink [font-stretch:116%] md:text-[44px]">
                {BEFORE_FILING} days
              </p>
              <p className="text-right text-[32px] leading-none font-medium tracking-[-0.02em] text-ink [font-stretch:116%] md:text-[44px]">
                {TOTAL_DAYS} days
              </p>
            </div>

            {/* track */}
            <div className="relative mt-5 h-10">
              <div className="absolute inset-y-0 left-0 bg-form" style={{ width: `${beforePct}%` }} />
              <div
                className="absolute inset-y-0 right-0 border border-rule-strong bg-[repeating-linear-gradient(135deg,rgb(23_32_51/0.10)_0_1px,transparent_1px_7px)]"
                style={{ width: `${100 - beforePct}%` }}
              />
              {/* filing marker */}
              <div className="absolute -top-3 -bottom-3 w-0.5 bg-ink" style={{ left: `calc(${beforePct}% - 1px)` }} />
            </div>

            {/* day axis */}
            <div className="relative mt-2 h-6 border-t border-rule-strong">
              {DAY_TICKS.map((d) => (
                <span key={d} className="absolute top-0 h-1.5 w-px bg-rule-strong" style={{ left: day(d) }} />
              ))}
              {DAY_TICKS.filter((d) => d % 2 === 0).map((d) => (
                <span
                  key={`l${d}`}
                  className="absolute top-2 -translate-x-1/2 text-xs text-ink-3 first:translate-x-0"
                  style={{ left: day(d) }}
                >
                  {d}
                </span>
              ))}
              <span className="absolute top-2 right-0 hidden text-xs text-ink-3 sm:inline">day {TOTAL_DAYS}</span>
            </div>
          </div>

          {/* what each stretch is */}
          <div className="mt-6 grid gap-6 sm:grid-cols-[var(--before)_1fr] sm:gap-0" style={{ ["--before" as string]: `${beforePct}%` }}>
            <div className="sm:pr-8">
              <p className="text-base font-medium text-ink">
                {BEFORE_FILING} days before the Bill of Entry is filed
              </p>
              <p className="mt-1 max-w-[46ch] text-sm text-ink-2">
                Collecting the documents and permits, classifying every line and preparing the declaration. This is the
                stretch ClearPath works on.
              </p>
            </div>
            <div className="sm:pl-4">
              <p className="text-base font-medium text-ink">{AFTER_FILING} days after filing</p>
              <p className="mt-1 max-w-[40ch] text-sm text-ink-2">
                Assessment, examination, payment and release. Up from 2.9 days in 2022.
              </p>
            </div>
          </div>
        </figure>

        {/* who holds the clock, and two facts that make the paperwork heavier */}
        <div className="mt-20 grid gap-14 md:mt-24 lg:grid-cols-12 lg:gap-12">
          <figure className="lg:col-span-7">
            <figcaption className="text-base font-medium text-ink">
              Who holds the clearance time at Chattogram
              <Cite id="trs-2022" />
            </figcaption>
            <p className="mt-1 text-sm text-ink-2">NBR Time Release Study 2022, share of total clearance time</p>
            <div aria-hidden="true" className="mt-5 flex h-8 gap-px">
              {SHARES.map((s) => (
                <div
                  key={s.who}
                  className={s.ours ? "bg-form" : "bg-rule-strong"}
                  style={{ width: `${s.pct}%`, minWidth: 4 }}
                />
              ))}
            </div>
            <ul className="mt-4 grid gap-x-8 gap-y-2 sm:grid-cols-2">
              {SHARES.map((s) => (
                <li key={s.who} className="flex items-baseline justify-between gap-4 border-b border-rule pb-2 text-sm">
                  <span className={s.ours ? "font-medium text-ink" : "text-ink-2"}>{s.who}</span>
                  <span className={s.ours ? "font-medium text-form-ink" : "text-ink-2"}>{s.pct}%</span>
                </li>
              ))}
            </ul>
          </figure>

          <ul className="grid content-start gap-8 lg:col-span-5 lg:border-l lg:border-rule lg:pl-12">
            <li>
              <p className="text-lg text-ink">
                Since {bswSince}, certificates, licences and permits from {bswFacts.organisations} organisations must go
                through the Bangladesh Single Window for customs clearance.
                <Cite id="bsw-2025" />
              </p>
              <p className="mt-2 text-sm text-ink-2">
                BTRC, BSTI, DGDA and the others each issue their own, and a missing one stalls the shipment.
              </p>
            </li>
            <li className="border-t border-rule pt-8">
              <p className="text-lg text-ink">
                Chattogram Custom House handles about 2,205 import Bills of Entry a day.
                <Cite id="fe-2026" />
                <Cite id="tbs-2026" />
              </p>
              <p className="mt-2 text-sm text-ink-2">
                Each one prepared from the shipping documents and keyed into ASYCUDA World by a C&amp;F agent.
              </p>
            </li>
          </ul>
        </div>
      </Container>
    </section>
  );
}
