import { Check, Minus } from "lucide-react";
import type { ReactNode } from "react";
import { Cite, Container, SectionHeading } from "./primitives";

type Cell = true | false | string;

const TOOLS = ["DutyBD", "dutycalculatorbd", "NBR duty calculator"] as const;

// From each tool's public pages (ClearPath concept note §6.2). Partial support is spelled out, not ticked.
const ROWS: Array<{ capability: string; tools: [Cell, Cell, Cell]; clearpath: string }> = [
  {
    capability: "Duty from a known HS code",
    tools: [true, true, true],
    clearpath: "Yes, free on every plan",
  },
  {
    capability: "HS code from invoice text",
    tools: ["Search by product name, you pick", "HS lookup, you pick", false],
    clearpath: "Top 3 from the invoice line, you confirm",
  },
  {
    capability: "Bill of Entry draft",
    tools: [false, false, false],
    clearpath: "SAD boxes, ready to key into ASYCUDA World",
  },
  {
    capability: "BSW permit check",
    tools: [false, false, false],
    clearpath: "Flags the missing permit, e.g. the BTRC NOC",
  },
  {
    capability: "Validation before filing",
    tools: [false, false, false],
    clearpath: "Totals, weights, codes, permits, exchange rate",
  },
];

function Mark({ value }: { value: Cell }): ReactNode {
  if (value === true)
    return (
      <span className="inline-flex items-center gap-1.5 text-ink">
        <Check className="size-4" strokeWidth={1.5} aria-hidden="true" />
        Yes
      </span>
    );
  if (value === false)
    return (
      <span className="inline-flex items-center gap-1.5 text-ink-3">
        <Minus className="size-4" strokeWidth={1.5} aria-hidden="true" />
        No
      </span>
    );
  return <span className="text-ink-2">{value}</span>;
}

export function FreeToolsComparison() {
  return (
    <section aria-labelledby="tools-title" className="pt-16 md:pt-20">
      <Container>
        <SectionHeading
          id="tools-title"
          title="Where the free tools stop"
          lead="DutyBD, dutycalculatorbd and NBR’s own calculator work out the duty once you know the HS code. The slow part is getting from a supplier’s invoice to that code, onto the form and past the permits."
        />
        {/* Below lg: one block per capability, ClearPath first, so nothing hides off-screen */}
        <dl className="mt-10 grid gap-6 md:grid-cols-2 md:gap-x-10 lg:hidden">
          {ROWS.map((r) => (
            <div key={r.capability} className="border-t border-rule pt-4">
              <dt className="text-base font-medium text-ink">{r.capability}</dt>
              <dd className="mt-2 flex items-start gap-1.5 rounded-cell bg-raised px-3 py-2 text-sm text-ink">
                <Check className="mt-0.5 size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                <span>
                  <span className="font-medium">ClearPath:</span> {r.clearpath}
                </span>
              </dd>
              <dd className="mt-2 grid gap-1 text-sm">
                {r.tools.map((v, j) => (
                  <span key={TOOLS[j]} className="flex flex-wrap items-baseline justify-between gap-x-4">
                    <span className="text-ink-2">{TOOLS[j]}</span>
                    <Mark value={v} />
                  </span>
                ))}
              </dd>
            </div>
          ))}
        </dl>
        {/* From lg the table fits the page width, so it needs no scroll region. Square cells on
            form-green hairlines, like the Bill of Entry itself. */}
        <table className="mt-12 hidden w-full border-collapse border border-form/30 bg-card text-left text-sm lg:table">
          <caption className="sr-only">Free duty tools compared with ClearPath</caption>
          <thead>
            <tr className="border-b border-form/30">
              <th scope="col" className="w-[22%] px-4 py-3 font-normal text-ink-2">
                <span className="sr-only">Capability</span>
              </th>
              {TOOLS.map((t) => (
                <th key={t} scope="col" className="w-[17%] border-l border-form/15 px-4 py-3 font-medium text-ink">
                  {t}
                </th>
              ))}
              <th scope="col" className="border-l border-form/30 bg-raised px-4 py-3 font-medium text-ink [font-stretch:112%]">
                ClearPath
              </th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((r) => (
              <tr key={r.capability} className="border-b border-form/15 align-top last:border-b-0">
                <th scope="row" className="px-4 py-4 font-medium text-ink">
                  {r.capability}
                </th>
                {r.tools.map((v, j) => (
                  <td key={TOOLS[j]} className="border-l border-form/15 px-4 py-4">
                    <Mark value={v} />
                  </td>
                ))}
                <td className="border-l border-form/30 bg-raised px-4 py-4 text-ink">
                  <span className="inline-flex items-start gap-1.5">
                    <Check className="mt-0.5 size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                    {r.clearpath}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-4 max-w-[70ch] text-sm text-ink-2">
          From each tool&rsquo;s public pages.
          <Cite id="free-tools" /> ClearPath keeps HS search and the duty estimate free too, and charges for the
          declaration work.
        </p>
      </Container>
    </section>
  );
}
