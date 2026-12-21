import type { ReactNode } from "react";
import { bswFacts } from "@/lib/sample-data";
import { BODY_GAP, Cite, Section, SectionHeading } from "./primitives";

const INDICATORS: Array<{ name: string; baseline: ReactNode }> = [
  {
    name: "Document-prep time per declaration",
    baseline: (
      <>
        7.4 days before filing today
        <Cite id="trs-2026" />
      </>
    ),
  },
  { name: "Blocking issues caught before filing", baseline: "Counted on every draft" },
  {
    name: "Permits sorted before filing",
    baseline: (
      <>
        {bswFacts.organisations} organisations on BSW since 1 July 2025
        <Cite id="bsw-2025" />
      </>
    ),
  },
];

const SUPPORTING = [
  { target: "8.2", measure: "Declarations per agent-hour" },
  { target: "16.6", measure: "HS codes changed at assessment" },
];

const cols = "md:grid-cols-[1fr_1fr]";

export function SdgImpact() {
  return (
    <Section id="impact" labelledBy="impact-title">
      <SectionHeading
        id="impact-title"
        title="Measured against SDG 9.4"
        lead="Less time, fewer amended filings, fewer permits chased late"
      />

      <div className={BODY_GAP}>
        <div aria-hidden="true" className={`hidden gap-8 border-b border-rule-strong pb-3 text-sm text-ink-2 md:grid ${cols}`}>
          <span>Indicator</span>
          <span>Starting point</span>
        </div>
        <dl>
          {INDICATORS.map((r) => (
            <div key={r.name} className={`grid gap-x-8 gap-y-1 border-b border-rule py-4 md:min-h-16 md:items-center ${cols}`}>
              <dt className="text-lg font-medium text-ink">{r.name}</dt>
              <dd className="text-base text-ink-2">
                <span className="sr-only">Starting point: </span>
                {r.baseline}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 flex flex-wrap gap-x-10 gap-y-2 text-base text-ink-2">
          {SUPPORTING.map((s) => (
            <span key={s.target}>
              <span className="font-medium text-ink">SDG {s.target}</span> · {s.measure}
            </span>
          ))}
        </p>
      </div>
    </Section>
  );
}
