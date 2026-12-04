"use client";

// Placeholder body for a step route. Tasks 3–5 replace each step page with the real screen.

import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useDemo } from "@/lib/demo-store";
import { nextStep, stepBySlug, stepIndex, type StepSlug } from "@/lib/steps";

export function StepPlaceholder({ slug, summary }: { slug: StepSlug; summary: string }) {
  const { done, markDone } = useDemo();
  const step = stepBySlug(slug);
  const next = nextStep(slug);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-[28px] display sm:text-[32px]">{step.label}</h1>
        <p className="mt-1 text-sm text-ink-2">
          Step {stepIndex(slug) + 1} of 6 · <span lang="bn">{step.labelBn}</span>
        </p>
        <p className="mt-2 max-w-[60ch] text-ink-2">{summary}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => markDone(slug)} disabled={done[slug]} variant={done[slug] ? "secondary" : "primary"}>
          {done[slug] ? <Check aria-hidden="true" /> : null}
          {done[slug] ? "Step done" : "Mark this step done"}
        </Button>
        {next ? (
          <Button href={next.href} variant="secondary">
            Next: {next.label}
            <ArrowRight aria-hidden="true" />
          </Button>
        ) : null}
      </div>
    </div>
  );
}
