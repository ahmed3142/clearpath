import Link from "next/link";
import { ArrowDown, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { apiBase } from "@/lib/api/client";
import { HeroForm } from "./HeroForm";
import { Container } from "./primitives";

// Runs during parsing, right after #hero-form, so the armed (hidden) state is in place before
// first paint. Not armed for reduced motion, and released after 3 s if the app never hydrates,
// so the server-rendered final state always ends up readable.
const ARM_SCRIPT = `(function(){var e=document.getElementById("hero-form");if(!e)return;try{if(window.matchMedia("(prefers-reduced-motion: reduce)").matches)return}catch(_){return}e.setAttribute("data-armed","");setTimeout(function(){if(!e.hasAttribute("data-live"))e.removeAttribute("data-armed")},3000)})();`;

export function Hero() {
  // Fixed when the site is built: with the API's address, a visitor's own invoice works too.
  const live = apiBase() !== undefined;
  return (
    <section aria-labelledby="hero-title" className="pt-10 pb-20 md:pt-14 lg:pt-16 lg:pb-16">
      <Container className="grid items-start gap-10 lg:grid-cols-12 lg:items-center lg:gap-12">
        <div className="lg:col-span-5">
          <h1
            id="hero-title"
            className="text-[40px] leading-[1.02] font-medium tracking-[-0.025em] text-ink [font-stretch:120%] sm:text-[56px]"
          >
            Invoice in.
            <br />
            Bill of Entry out.
          </h1>
          <p className="mt-6 max-w-[44ch] text-lg text-ink-2">
            For Chattogram C&amp;F agents and importers: ClearPath reads the supplier&rsquo;s invoice and drafts the
            Bill of Entry, with HS codes you confirm, duty in taka and the Bangladesh Single Window permits you still
            need.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button href="/app/declaration/upload/" size="lg">
              Open the demo declaration
              <ArrowRight aria-hidden="true" />
            </Button>
            <Button href="#how" size="lg" variant="secondary">
              How it works
              <ArrowDown aria-hidden="true" />
            </Button>
          </div>
          <p className="mt-6 text-sm text-ink-2">
            {live ? "Working prototype · your invoice or the sample" : "Round 1 prototype · sample data"} · no sign-up ·{" "}
            <Link
              href="/app/declaration/bill-of-entry/"
              className="whitespace-nowrap text-ink underline decoration-rule-strong hover:decoration-ink"
            >
              Skip to the Bill of Entry draft
            </Link>
          </p>
        </div>
        <div className="lg:col-span-7">
          <HeroForm />
          <script dangerouslySetInnerHTML={{ __html: ARM_SCRIPT }} />
        </div>
      </Container>
    </section>
  );
}
