import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Container } from "./primitives";

export function Status() {
  return (
    <section aria-labelledby="status-title" className="border-t border-rule bg-raised py-16 md:py-20">
      <Container className="grid gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-6">
          <h2
            id="status-title"
            className="text-[28px] leading-[1.12] font-medium tracking-[-0.02em] text-ink [font-stretch:116%] md:text-[36px]"
          >
            Round 1 prototype. The working engine is built Dec 11&ndash;20, 2026.
          </h2>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button href="/app/declaration/upload/" size="lg">
              Open the demo declaration
              <ArrowRight aria-hidden="true" />
            </Button>
            <Button href="/app/" size="lg" variant="secondary">
              See the declarations queue
            </Button>
          </div>
        </div>
        <dl className="grid content-start gap-6 text-base lg:col-span-6 lg:pt-2">
          <div className="border-t border-rule-strong pt-4">
            <dt className="font-medium text-ink">Real in this prototype</dt>
            <dd className="mt-1 text-ink-2">
              NBR FY2026-27 tariff codes and rates, the BTRC and BSTI permit rules, and SAD box numbers and labels from
              NBR&rsquo;s form.
            </dd>
          </div>
          <div className="border-t border-rule-strong pt-4">
            <dt className="font-medium text-ink">Sample</dt>
            <dd className="mt-1 text-ink-2">
              Companies, documents, vessel, BIN and AIN numbers, confidence values and the exchange rate. Nothing on
              screen comes from OCR or a model yet; that work starts on 11 Dec 2026.
            </dd>
          </div>
        </dl>
      </Container>
    </section>
  );
}
