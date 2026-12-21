import type { ReactNode } from "react";
import { bdt, count } from "@/lib/format";
import { BODY_GAP, Section, SectionHeading } from "./primitives";

// Exactly as PRODUCT.md "Capabilities and Constraints" (concept doc §8, desk research).
type Plan = {
  name: string;
  /** monthly price in taka; null = no monthly fee */
  monthly: number | null;
  /** drafts included a month; null = pay per draft */
  drafts: number | null;
  seats?: number;
  perDraft?: number;
};

const PLANS: Plan[] = [
  { name: "Free", monthly: 0, drafts: 3 },
  { name: "Starter", monthly: 2000, drafts: 20 },
  { name: "Pro", monthly: 6000, drafts: 80, seats: 3 },
  { name: "Agency", monthly: 15000, drafts: 250, seats: 10 },
  { name: "Pay-as-you-go", monthly: null, drafts: null, perDraft: 200 },
];

function perDraft(p: Plan): string {
  if (p.perDraft !== undefined) return bdt(p.perDraft);
  if (!p.monthly || !p.drafts) return "Free";
  return bdt(Math.round(p.monthly / p.drafts));
}

/** One labelled fact in a plan column, label above value. */
function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="border-t border-rule py-2.5">
      <dt className="text-sm text-ink-2">{label}</dt>
      <dd className="mt-0.5 text-base text-ink">{children}</dd>
    </div>
  );
}

export function Pricing() {
  return (
    <Section id="pricing" labelledBy="pricing-title">
      <SectionHeading
        id="pricing-title"
        title="Free for the lookup, paid for the declaration"
        lead="HS search and duty estimates stay free"
      />

      <ul className={`${BODY_GAP} grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-5 lg:gap-x-0`}>
        {PLANS.map((p, i) => (
          <li key={p.name} className={i > 0 ? "lg:border-l lg:border-rule lg:pl-6" : "lg:pr-6"}>
            <h3 className="display-soft text-xl text-ink">{p.name}</h3>
            <p className="mt-2 flex min-h-16 flex-col text-ink lg:min-h-12 lg:flex-row lg:items-baseline lg:gap-1.5">
              {p.monthly === null ? (
                <span className="text-base text-ink-2">No monthly fee</span>
              ) : (
                <>
                  <span className="display text-3xl leading-none md:text-4xl">{bdt(p.monthly)}</span>
                  <span className="text-sm text-ink-2">a month</span>
                </>
              )}
            </p>
            <dl className="mt-4">
              <Fact label="Drafts">
                {p.drafts === null ? (
                  <>{bdt(p.perDraft ?? 0)} each</>
                ) : (
                  <>
                    {count(p.drafts)} a month
                    {p.seats ? <>, {p.seats} seats</> : null}
                  </>
                )}
              </Fact>
              <Fact label="Per draft">{perDraft(p)}</Fact>
            </dl>
          </li>
        ))}
      </ul>
      <p className="mt-8 text-sm text-ink-2">
        One draft is one Bill of Entry
        <span className="bn">
          {" "}
          (<span lang="bn">বিল অব এন্ট্রি খসড়া</span>)
        </span>
      </p>
    </Section>
  );
}
