import { ExternalLink } from "lucide-react";
import { Wordmark } from "@/components/brand/Wordmark";
import { Container } from "./primitives";
import { SOURCES } from "./sources";

export function Footer() {
  return (
    <footer className="border-t border-rule pt-14 pb-12 md:pt-16">
      <Container>
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
          <Wordmark />
          <p className="text-sm text-ink-2">Team TI_TS · Aethermind 2026 · Track 2.5 Industry &amp; Enterprise Automation</p>
        </div>

        <h2 id="sources" className="mt-12 text-base font-medium text-ink">
          Sources
        </h2>
        <ol className="mt-4 gap-x-12 text-sm md:columns-2">
          {SOURCES.map((s, i) => (
            <li key={s.id} id={`source-${i + 1}`} className="mb-3 grid scroll-mt-20 break-inside-avoid grid-cols-[24px_1fr] gap-1 target:bg-form-tint">
              <span className="text-ink-3">{i + 1}</span>
              <span>
                <span className="text-ink">{s.title}.</span> <span className="text-ink-2">{s.note}.</span>{" "}
                {s.links.map((l, j) => (
                  <span key={l.href}>
                    {j > 0 ? <span className="text-ink-3"> · </span> : null}
                    <a
                      href={l.href}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-ink-2 underline decoration-rule-strong hover:text-ink hover:decoration-ink"
                    >
                      {l.label}
                      <ExternalLink className="size-4" strokeWidth={1.5} aria-hidden="true" />
                      <span className="sr-only">(opens in a new tab)</span>
                    </a>
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ol>

        <p className="mt-10 border-t border-rule pt-6 text-sm text-ink-2">
          The figures on this page and in the sample consignment are sample data. Companies, people, vessels and
          document numbers are fictional; tariff codes and rates follow the NBR FY2026-27 operative tariff.
        </p>
      </Container>
    </footer>
  );
}
