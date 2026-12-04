import { ArrowRight } from "lucide-react";
import { Wordmark } from "@/components/brand/Wordmark";
import { Button } from "@/components/ui/Button";
import { SampleNote } from "@/components/ui/SampleNote";

// Placeholder: Task 2 replaces this with the landing page.
export default function Home() {
  return (
    <>
      <header className="mx-auto flex h-14 max-w-[1600px] items-center px-4 sm:px-6">
        <Wordmark />
      </header>
      <main id="main" className="mx-auto max-w-[1600px] px-4 py-16 sm:px-6">
        <h1 className="max-w-[16ch] text-[40px] display sm:text-[56px]">Invoice in. Bill of Entry out.</h1>
        <p className="mt-4 max-w-[52ch] text-lg text-ink-2">
          ClearPath reads the shipping documents, suggests HS codes you confirm, works out the duty and flags the
          Bangladesh Single Window permits before you file.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button href="/app/declaration/upload/" size="lg">
            Open the demo declaration
            <ArrowRight aria-hidden="true" />
          </Button>
          <Button href="/app/" size="lg" variant="secondary">
            Declarations
          </Button>
        </div>
        <SampleNote className="mt-10" />
      </main>
    </>
  );
}
