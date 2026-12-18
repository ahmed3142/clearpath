"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useDemo } from "@/lib/demo-store";
import { useLiveBoe, useLiveDeclaration } from "@/lib/live-declaration";
import { stepBySlug, type StepSlug } from "@/lib/steps";
import { StepTitle } from "@/components/app/queue/text";
import { LiveStatus } from "./LiveStatus";

/** Missing details named on screen; with more, the rest are counted. */
const SHOWN = 12;

/** Whether an uploaded invoice has no draft yet. The sample always has something to show. */
export function useDraftPending(): boolean {
  const { declaration } = useDemo();
  const boe = useLiveBoe();
  return declaration.kind === "upload" && boe === undefined;
}

/**
 * What Duty, BSW permits and Bill of Entry show for an uploaded invoice until its draft is
 * worked out: exactly what is missing, each with a link to its field, or that it is on its way.
 */
export function DraftPending({ slug }: { slug: StepSlug }) {
  const { declaration } = useDemo();
  const { status } = useLiveDeclaration();
  const step = stepBySlug(slug);
  const extract = stepBySlug("extract").href;
  const problems = declaration.kind === "upload" ? declaration.problems : [];
  return (
    <div className="flex flex-col gap-6">
      <StepTitle label={step.label} labelBn={step.labelBn}>
        {status === "incomplete" ? (
          <p>
            This step is worked out from the whole declaration. {problems.length}{" "}
            {problems.length === 1 ? "detail is" : "details are"} still needed on the Extract step.
          </p>
        ) : null}
      </StepTitle>
      <LiveStatus />
      {status === "incomplete" ? (
        <section aria-label="Still needed" className="flex flex-col gap-4">
          <ul className="divide-y divide-rule border-y border-rule text-sm">
            {problems.slice(0, SHOWN).map((p) => (
              <li key={p.id} className="flex flex-col gap-x-4 py-2.5 sm:flex-row sm:items-baseline">
                <Link
                  href={`${extract}#${p.id}`}
                  className="font-medium text-ink underline decoration-rule-strong hover:decoration-ink sm:w-[18rem] sm:shrink-0"
                >
                  {p.label}
                </Link>
                {p.kind === "missing" ? null : <span className="text-ink-2">{p.message}</span>}
              </li>
            ))}
            {problems.length > SHOWN ? <li className="py-2.5 text-ink-2">and {problems.length - SHOWN} more</li> : null}
          </ul>
          <div>
            <Button href={`${extract}#${problems[0].id}`}>
              Fill in the details
              <ArrowRight aria-hidden="true" />
            </Button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
