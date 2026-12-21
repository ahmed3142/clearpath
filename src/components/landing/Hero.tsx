import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { HeroForm } from "./HeroForm";
import { Container } from "./primitives";

// Runs during parsing, right after #hero-form, so the armed (hidden) state is in place before
// first paint. Not armed for reduced motion, and released after 3 s if the app never hydrates,
// so the server-rendered final state always ends up readable.
const ARM_SCRIPT = `(function(){var e=document.getElementById("hero-form");if(!e)return;try{if(window.matchMedia("(prefers-reduced-motion: reduce)").matches)return}catch(_){return}e.setAttribute("data-armed","");setTimeout(function(){if(!e.hasAttribute("data-live"))e.removeAttribute("data-armed")},3000)})();`;

export function Hero() {
  return (
    // The first screen is one composition: from lg it fills the viewport under the 57px nav.
    <section aria-labelledby="hero-title" className="flex flex-col py-10 md:py-16 lg:min-h-[calc(100svh-57px)] lg:py-12">
      <Container className="grid flex-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-5">
          <h1 id="hero-title" className="display text-[40px] leading-[1.04] text-ink sm:text-6xl">
            Invoice in.
            <br />
            Bill of Entry out.
          </h1>
          <p className="mt-5 max-w-[30ch] text-lg text-ink-2 md:text-xl">
            HS codes, duty and BSW permits, drafted from the supplier&rsquo;s invoice
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button href="/app/declaration/upload/" size="lg">
              Start a declaration
              <ArrowRight aria-hidden="true" />
            </Button>
            <Button href="/demo/" size="lg" variant="secondary">
              Try the demo
            </Button>
          </div>
        </div>
        <div className="lg:col-span-7">
          <HeroForm />
          <script dangerouslySetInnerHTML={{ __html: ARM_SCRIPT }} />
        </div>
      </Container>
    </section>
  );
}
