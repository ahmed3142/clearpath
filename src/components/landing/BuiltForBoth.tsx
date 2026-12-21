import { BODY_GAP, Section, SectionHeading } from "./primitives";

type Persona = {
  id: string;
  who: string;
  steps: string[];
};

const PEOPLE: Persona[] = [
  {
    id: "agent",
    who: "C&F agents",
    steps: [
      "Confirm HS codes, stop on doubtful ones",
      "Catch missing BSW permits before arrival",
      "Key the checked draft into ASYCUDA World",
    ],
  },
  {
    id: "importer",
    who: "Importers",
    steps: [
      "See the duty in taka before shipment",
      "Apply for permits before the Bill of Entry stalls",
      "Check the agent’s Bill of Entry against the draft",
    ],
  },
];

export function BuiltForBoth() {
  return (
    <Section labelledBy="both-title">
      <SectionHeading id="both-title" title="Built for the agent who files and the importer who pays" />
      <div className={`${BODY_GAP} grid gap-12 md:grid-cols-2 md:gap-0`}>
        {PEOPLE.map((p, i) => (
          <article
            key={p.id}
            aria-labelledby={`${p.id}-who`}
            className={i === 1 ? "md:border-l md:border-rule md:pl-12" : "md:pr-12"}
          >
            <h3 id={`${p.id}-who`} className="display-soft text-2xl text-ink">
              {p.who}
            </h3>
            <ol className="mt-4">
              {p.steps.map((s, n) => (
                <li key={n} className="grid min-h-14 grid-cols-[32px_1fr] items-center gap-2 border-t border-rule py-3 text-base text-ink">
                  <span className="text-sm text-ink-3">{n + 1}</span>
                  <span>{s}</span>
                </li>
              ))}
            </ol>
          </article>
        ))}
      </div>
    </Section>
  );
}
