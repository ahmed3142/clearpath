import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/Button";

export const metadata: Metadata = { title: "Declarations" };

// Placeholder: Task 3 replaces this with the declarations queue.
export default function DeclarationsPage() {
  return (
    <main id="main" className="mx-auto w-full max-w-[1600px] px-4 py-8 sm:px-6">
      <h1 className="text-[28px] display sm:text-[36px]">Declarations</h1>
      <p className="mt-2 max-w-[60ch] text-ink-2">
        Consignments in progress for this C&amp;F office. Open the demo declaration to walk one from invoice to Bill of
        Entry.
      </p>
      <div className="mt-6">
        <Button href="/app/declaration/upload/">
          Open the demo declaration
          <ArrowRight aria-hidden="true" />
        </Button>
      </div>
    </main>
  );
}
