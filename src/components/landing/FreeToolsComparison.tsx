import { Check, Minus } from "lucide-react";
import type { ReactNode } from "react";
import { BODY_GAP, Cite, Section, SectionHeading } from "./primitives";

type Cell = true | false | string;

const TOOLS = ["DutyBD", "dutycalculatorbd", "NBR duty calculator"] as const;

// From each tool's public pages (ClearPath concept note §6.2). Partial support is spelled out, not ticked.
const ROWS: Array<{ capability: string; tools: [Cell, Cell, Cell]; clearpath: string }> = [
  { capability: "Duty from an HS code", tools: [true, true, true], clearpath: "Yes, free" },
  { capability: "HS code from invoice", tools: ["Name search", "HS lookup", false], clearpath: "Top 3, you confirm" },
  { capability: "Bill of Entry draft", tools: [false, false, false], clearpath: "SAD boxes" },
  { capability: "BSW permit check", tools: [false, false, false], clearpath: "Flags missing permits" },
  { capability: "Checks before filing", tools: [false, false, false], clearpath: "Totals, codes, permits" },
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

function Yes({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 font-medium text-form-ink">
      <Check className="size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
      {children}
    </span>
  );
}

export function FreeToolsComparison() {
  return (
    <Section labelledBy="tools-title">
      <SectionHeading
        id="tools-title"
        title="Where the free tools stop"
        lead={
          <>
            They stop at the duty for a known HS code
            <Cite id="free-tools" />
          </>
        }
      />
      {/* Below lg: one block per capability, ClearPath first, so nothing hides off-screen */}
      <dl className={`${BODY_GAP} grid gap-x-10 md:grid-cols-2 lg:hidden`}>
        {ROWS.map((r) => (
          <div key={r.capability} className="border-t border-rule py-4">
            <dt className="text-base font-medium text-ink">{r.capability}</dt>
            <dd className="mt-2 text-sm">
              <span className="sr-only">ClearPath: </span>
              <Yes>{r.clearpath}</Yes>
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
      {/* From lg the table fits the page width: hairline rows, the ClearPath column on a form tint */}
      <table className={`${BODY_GAP} hidden w-full border-collapse text-left text-sm lg:table`}>
        <caption className="sr-only">Free duty tools compared with ClearPath</caption>
        <thead>
          <tr className="border-b border-rule-strong">
            <th scope="col" className="w-[24%] py-3 pr-4 font-normal text-ink-2">
              <span className="sr-only">Capability</span>
            </th>
            {TOOLS.map((t) => (
              <th key={t} scope="col" className="w-[17%] px-4 py-3 font-medium text-ink">
                {t}
              </th>
            ))}
            <th scope="col" className="bg-form-tint px-4 py-3 font-medium text-form-ink">
              ClearPath
            </th>
          </tr>
        </thead>
        <tbody>
          {ROWS.map((r) => (
            <tr key={r.capability} className="h-14 border-b border-rule">
              <th scope="row" className="py-3 pr-4 text-base font-medium text-ink">
                {r.capability}
              </th>
              {r.tools.map((v, j) => (
                <td key={TOOLS[j]} className="px-4 py-3">
                  <Mark value={v} />
                </td>
              ))}
              <td className="bg-form-tint px-4 py-3">
                <Yes>{r.clearpath}</Yes>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  );
}
