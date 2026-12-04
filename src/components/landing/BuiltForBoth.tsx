import type { ReactNode } from "react";
import { lineByNo } from "@/lib/declaration";
import { bdt, count } from "@/lib/format";
import { consignment, dutyTotals, hsCandidates, lineItems } from "@/lib/sample-data";
import { Container, FormRule, SectionHeading } from "./primitives";

const router = lineItems[0];
const led = hsCandidates.find((c) => c.needsReview);
const ledTop = led?.candidates.find((c) => c.rank === 1);
const ledCostly = led?.candidates.find((c) => c.deltaVsConfirmedBdt > 0);
const ledName = led ? lineByNo(led.lineNo)?.shortName : undefined;
const confirmedLines = hsCandidates.filter((c) => !c.needsReview).length;
const eta = new Date(`${consignment.transport.eta}T00:00:00Z`).toLocaleDateString("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

type Persona = {
  id: string;
  who: string;
  context: string;
  steps: ReactNode[];
};

const PEOPLE: Persona[] = [
  {
    id: "agent",
    who: "A C&F agent in Agrabad",
    context: "Files for many importers a week, against vessel arrival and demurrage.",
    steps: [
      <>Gets the invoice, packing list, B/L and L/C for {consignment.id} from the importer by email.</>,
      <>Uploads them. Six lines come back as declaration items, each value tagged with its SAD box.</>,
      <>
        Confirms {confirmedLines} HS codes at a glance and stops on {ledName} at{" "}
        {ledTop?.confidence.toFixed(2)}: picks {ledTop?.code} over {ledCostly?.code}, which would have added{" "}
        {ledCostly ? bdt(ledCostly.deltaVsConfirmedBdt) : null} in tax.
      </>,
      <>
        Sees the BTRC import NOC missing for {count(router.quantity)} routers and asks the importer to apply on BSW
        before the vessel is due on {eta}.
      </>,
      <>Keys the checked draft into ASYCUDA World as soon as the NOC is on file.</>,
    ],
  },
  {
    id: "importer",
    who: "An import manager in Tejgaon",
    context: "Brings in a few containers a year and wants the cost and the paperwork clear before the ship arrives.",
    steps: [
      <>Uploads the supplier&rsquo;s invoice before shipment to see the duty in taka.</>,
      <>
        Reads the estimate: {bdt(dutyTotals.totalTax)} in tax on an assessable value of {bdt(dutyTotals.avBdt)}, with
        CD, RD, SD, VAT, AT and AIT explained in plain language.
      </>,
      <>Learns the routers need a BTRC NOC and applies on the Bangladesh Single Window now, not after the Bill of Entry stalls.</>,
      <>Shares the draft with their C&amp;F agent and checks the agent&rsquo;s Bill of Entry against it before it is filed.</>,
    ],
  },
];

export function BuiltForBoth() {
  return (
    <section aria-labelledby="both-title" className="pt-16 md:pt-20">
      <Container>
        <FormRule>
        <SectionHeading
          id="both-title"
          title="Built for the agent who files and the importer who pays"
          lead="Two people touch every Bill of Entry. ClearPath gives them the same draft, with the detail each one needs."
        />
        <div className="mt-10 grid gap-12 md:mt-12 md:grid-cols-2 md:gap-0">
          {PEOPLE.map((p, i) => (
            <article
              key={p.id}
              aria-labelledby={`${p.id}-who`}
              className={i === 1 ? "md:border-l md:border-rule md:pl-12" : "md:pr-12"}
            >
              <h3 id={`${p.id}-who`} className="text-xl font-medium text-ink [font-stretch:112%]">
                {p.who}
              </h3>
              <p className="mt-1 text-base text-ink-2 md:min-h-12">{p.context}</p>
              <ol className="mt-6 grid gap-0">
                {p.steps.map((s, n) => (
                  <li key={n} className="grid grid-cols-[28px_1fr] gap-2 border-t border-rule py-3 text-base text-ink">
                    <span className="text-sm text-ink-3">{n + 1}</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ol>
            </article>
          ))}
        </div>
        <p className="mt-8 text-sm text-ink-2">Illustrative workflows on the sample consignment. Not customer stories.</p>
        </FormRule>
      </Container>
    </section>
  );
}
