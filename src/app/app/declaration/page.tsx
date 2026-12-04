import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { STEPS } from "@/lib/steps";

export const metadata: Metadata = { title: "Declaration" };

export default function DeclarationIndex() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[28px] display sm:text-[32px]">Demo declaration</h1>
      <p className="max-w-[60ch] text-ink-2">
        Six steps take this consignment from shipping documents to a Bill of Entry you can key into ASYCUDA World.
      </p>
      <div>
        <Button href={STEPS[0].href}>
          Start with the documents
          <ArrowRight aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
