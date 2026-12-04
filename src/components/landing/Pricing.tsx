import { bdt, count } from "@/lib/format";
import { Container, FormRule, SectionHeading } from "./primitives";

// Exactly as PRODUCT.md "Capabilities and Constraints" (concept doc §8, desk research).
type Plan = {
  name: string;
  /** monthly price in taka; null = no monthly fee */
  monthly: number | null;
  /** drafts included a month; null = pay per draft */
  drafts: number | null;
  seats?: number;
  perDraft?: number;
  includes: string;
  suits: string;
};

const PLANS: Plan[] = [
  {
    name: "Free",
    monthly: 0,
    drafts: 3,
    includes: "HS search and duty estimate",
    suits: "An importer checking one shipment",
  },
  { name: "Starter", monthly: 2000, drafts: 20, includes: "Drafts, permit checks, validation", suits: "A small importer or a solo agent" },
  { name: "Pro", monthly: 6000, drafts: 80, seats: 3, includes: "Everything in Starter", suits: "A C&F office" },
  { name: "Agency", monthly: 15000, drafts: 250, seats: 10, includes: "Everything in Pro", suits: "A C&F agency filing every day" },
  {
    name: "Pay-as-you-go",
    monthly: null,
    drafts: null,
    perDraft: 200,
    includes: "Drafts, permit checks, validation",
    suits: "Importers who file now and then",
  },
];

function perDraft(p: Plan): string {
  if (p.perDraft !== undefined) return bdt(p.perDraft);
  if (!p.monthly || !p.drafts) return "Free";
  return bdt(Math.round(p.monthly / p.drafts));
}

const cols = "md:grid-cols-[1.1fr_1fr_1.3fr_0.8fr_1.6fr]";

export function Pricing() {
  return (
    <section id="pricing" aria-labelledby="pricing-title" className="scroll-mt-14 pt-16 md:pt-20">
      <Container>
        <FormRule>
        <SectionHeading
          id="pricing-title"
          title="Free for the lookup, paid for the declaration"
          lead="HS search and duty estimates stay free, like the tools agents already use, and the Free plan includes 3 drafts a month. Plans pay for what those tools do not do: drafting, permit checks and validation."
        />

        {/* Square cells on form-green hairlines, like the Bill of Entry the plans pay for */}
        <div className="mt-10 border border-form/30 bg-card md:mt-12">
          <div
            aria-hidden="true"
            className={`hidden gap-6 border-b border-form/30 px-5 py-3 text-sm text-ink-2 md:grid ${cols}`}
          >
            <span>Plan</span>
            <span>Per month</span>
            <span>Drafts and seats</span>
            <span>Per draft, used in full</span>
            <span>Suits</span>
          </div>
          <ul>
            {PLANS.map((p) => (
              <li
                key={p.name}
                className={`grid gap-x-6 gap-y-2 border-b border-form/15 px-5 py-5 last:border-b-0 md:items-baseline ${cols}`}
              >
                <h3 className="text-lg font-medium text-ink [font-stretch:112%]">{p.name}</h3>
                <p className="text-ink">
                  {p.monthly === null ? (
                    <span className="text-base text-ink-2">No monthly fee</span>
                  ) : (
                    <>
                      <span className="text-[28px] leading-none font-medium tracking-[-0.01em] [font-stretch:112%]">
                        {bdt(p.monthly)}
                      </span>{" "}
                      {/* Visible below md; from md the column header says it, but screen readers still need it here */}
                      <span className="text-sm text-ink-2 md:sr-only">a month</span>
                    </>
                  )}
                </p>
                <p className="text-base text-ink">
                  {p.drafts === null ? (
                    <>{bdt(p.perDraft ?? 0)} per draft</>
                  ) : (
                    <>
                      {count(p.drafts)} drafts a month
                      {p.seats ? <>, {p.seats} seats</> : null}
                    </>
                  )}
                  <span className="block text-sm text-ink-2">{p.includes}</span>
                </p>
                <p className="text-base text-ink">
                  <span className="mr-1 text-sm text-ink-2 md:sr-only">Per draft, used in full:</span>{" "}
                  {perDraft(p)}
                </p>
                <p className="text-base text-ink-2">
                  <span className="sr-only">Suits: </span>
                  {p.suits}
                </p>
              </li>
            ))}
          </ul>
        </div>
        <p className="mt-4 max-w-[70ch] text-sm text-ink-2">
          A draft is one Bill of Entry (<span lang="bn">বিল অব এন্ট্রি খসড়া</span>), every item block included.
          Proposed pricing, in taka. Nothing is charged in the Round 1 prototype.
        </p>
        </FormRule>
      </Container>
    </section>
  );
}
