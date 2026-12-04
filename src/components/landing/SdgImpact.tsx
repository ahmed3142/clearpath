import type { ReactNode } from "react";
import { Stamp } from "@/components/sad/Stamp";
import { bswFacts, validations } from "@/lib/sample-data";
import { Cite, Container, FormRule, SectionHeading } from "./primitives";

const blocking = validations.filter((v) => v.result === "fail").length;

const INDICATORS: Array<{ name: string; measure: string; baseline: ReactNode }> = [
  {
    name: "Document-prep time per declaration",
    measure: "Minutes from the first upload to a checked draft, logged on every declaration",
    baseline: (
      <>
        Today 7.4 days pass at Chattogram before the Bill of Entry is filed
        <Cite id="trs-2026" />
      </>
    ),
  },
  {
    name: "Rejections and amendments avoided",
    measure: "Blocking issues caught before filing: missing permits, codes not in the tariff, totals that do not add up",
    baseline: (
      <>
        On the sample consignment, {blocking} missing permit and 1 costly HS pick{" "}
        <Stamp tone="form" size="sm" text="Caught before filing" className="align-middle" />
      </>
    ),
  },
  {
    name: "Permits sorted before filing",
    measure: "Missing permits flagged on each declaration and applied for on the Bangladesh Single Window before the Bill of Entry is filed, not after customs asks",
    baseline: (
      <>
        Since 1 July 2025, CLPs from {bswFacts.organisations} organisations go through BSW
        <Cite id="bsw-2025" />, and a missing one stalls the Bill of Entry
      </>
    ),
  },
];

const SUPPORTING = [
  {
    target: "8.2",
    title: "Higher productivity through technology",
    text: "Declarations prepared per agent-hour, for C&F offices and small importers alike.",
  },
  {
    target: "16.6",
    title: "Effective, accountable institutions",
    text: "Every value traces to its line on the invoice and its SAD box, so agent and assessor read the same evidence. Measured as HS codes changed at assessment.",
  },
];

export function SdgImpact() {
  return (
    <section id="impact" aria-labelledby="impact-title" className="scroll-mt-14 pt-16 pb-20 md:pt-20 md:pb-28">
      <Container>
        <FormRule>
        <SectionHeading
          id="impact-title"
          title="Measured against SDG 9.4"
          lead="Target 9.4 asks industries to upgrade for resource-use efficiency. For a customs declaration that means less time, fewer amended filings and fewer permits chased after filing, each one counted."
        />

        {/* A square, form-ruled register: the same hairlines as the Bill of Entry, no soft card */}
        <div className="mt-10 border border-form/30 bg-card md:mt-12">
          <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-form/30 px-4 py-3 md:px-5">
            <span className="text-2xl font-medium text-ink [font-stretch:116%]">SDG 9.4</span>
            <span className="text-base text-ink-2">Primary target · three indicators</span>
          </p>
          {/* Below lg: one block per indicator, so no prose is cut off at the frame edge */}
          <dl className="grid lg:hidden">
            {INDICATORS.map((r) => (
              <div key={r.name} className="border-b border-form/15 px-4 py-4 last:border-b-0">
                <dt className="text-base font-medium text-ink">{r.name}</dt>
                <dd className="mt-3">
                  <span className="block text-sm text-ink-2">How ClearPath measures it</span>
                  <span className="mt-0.5 block text-base text-ink">{r.measure}</span>
                </dd>
                <dd className="mt-3">
                  <span className="block text-sm text-ink-2">Starting point</span>
                  <span className="mt-0.5 block text-base text-ink">{r.baseline}</span>
                </dd>
              </div>
            ))}
          </dl>
          {/* From lg the table fits the frame, so it needs no scroll region */}
          <table className="hidden w-full border-collapse text-left text-sm lg:table">
            <caption className="sr-only">SDG 9.4 indicators</caption>
            <thead>
              <tr className="border-b border-form/30 text-ink-2">
                <th scope="col" className="w-[26%] px-5 py-3 font-normal">
                  Indicator
                </th>
                <th scope="col" className="w-[40%] border-l border-form/15 px-5 py-3 font-normal">
                  How ClearPath measures it
                </th>
                <th scope="col" className="border-l border-form/15 px-5 py-3 font-normal">
                  Starting point
                </th>
              </tr>
            </thead>
            <tbody>
              {INDICATORS.map((r) => (
                <tr key={r.name} className="border-b border-form/15 align-top last:border-b-0">
                  <th scope="row" className="px-5 py-4 text-base font-medium text-ink">
                    {r.name}
                  </th>
                  <td className="border-l border-form/15 px-5 py-4 text-base text-ink-2">{r.measure}</td>
                  <td className="border-l border-form/15 px-5 py-4 text-base text-ink">{r.baseline}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-6 grid gap-6 md:grid-cols-2">
          {SUPPORTING.map((s) => (
            <div key={s.target} className="border-t border-rule pt-5">
              <p className="flex flex-wrap items-baseline gap-x-3">
                <span className="text-lg font-medium text-ink [font-stretch:116%]">SDG {s.target}</span>
                <span className="text-sm text-ink-2">Supporting · {s.title}</span>
              </p>
              <p className="mt-2 max-w-[52ch] text-base text-ink-2">{s.text}</p>
            </div>
          ))}
        </div>
        </FormRule>
      </Container>
    </section>
  );
}
