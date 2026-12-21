import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Section } from "./primitives";

/** Closing call to action: the last band before the footer. */
export function Status() {
  return (
    <Section labelledBy="status-title">
      <div className="flex flex-col items-start gap-8 md:flex-row md:items-end md:justify-between">
        <h2 id="status-title" className="display max-w-[16ch] text-4xl leading-[1.08] text-ink md:text-6xl">
          Your next Bill of Entry, from the invoice
        </h2>
        <div className="flex flex-wrap gap-3">
          <Button href="/app/declaration/upload/" size="lg">
            Start a declaration
            <ArrowRight aria-hidden="true" />
          </Button>
          <Button href="/demo/" size="lg" variant="secondary">
            Try the demo
          </Button>
        </div>
      </div>
    </Section>
  );
}
