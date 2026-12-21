import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { STEPS } from "@/lib/steps";
import { PageTransition } from "@/components/motion/PageTransition";

export const metadata: Metadata = { title: "Declaration" };

export default function DeclarationIndex() {
  return (
    <PageTransition>
      <div className="flex flex-col gap-4">
        <h1 className="text-[28px] display sm:text-[32px]">New declaration</h1>
        <p className="text-ink-2">From commercial invoice to Bill of Entry</p>
        <div>
          <Button href={STEPS[0].href}>
            Upload invoice
            <ArrowRight aria-hidden="true" />
          </Button>
        </div>
      </div>
    </PageTransition>
  );
}
