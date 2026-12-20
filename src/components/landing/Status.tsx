import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { apiBase } from "@/lib/api/client";
import { Container } from "./primitives";

export function Status() {
  const live = apiBase() !== undefined;
  return (
    <section aria-labelledby="status-title" className="border-t border-rule py-16 md:py-20">
      <Container className="grid gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-6">
          <h2
            id="status-title"
            className="text-[28px] leading-[1.12] font-medium tracking-[-0.02em] text-ink [font-stretch:116%] md:text-[36px]"
          >
            {live
              ? "A working prototype, built 11–20 Dec 2026"
              : "Round 1 prototype, with the working engine built 11–20 Dec 2026"}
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
              {live ? (
                <>
                  Reading your invoice, HS suggestions from our own model, duty, permit checks and the Bill of Entry
                  draft, all worked out when you ask. The codes and rates are NBR&rsquo;s for FY2026-27. In our own test,
                  the right code was among the three suggested for 88 of 191 products (46%), so you confirm every one.
                </>
              ) : (
                <>
                  NBR FY2026-27 tariff codes and rates, the BTRC and BSTI permit rules, and SAD box numbers and labels
                  from NBR&rsquo;s form.
                </>
              )}
            </dd>
          </div>
          <div className="border-t border-rule-strong pt-4">
            <dt className="font-medium text-ink">Sample</dt>
            <dd className="mt-1 text-ink-2">
              {live
                ? "The sample consignment: its companies, documents, vessel, BIN and AIN numbers and exchange rate. Also the declarations queue, and the figures in the pictures on this page, confidence values included."
                : "Companies, documents, vessel, BIN and AIN numbers, confidence values and the exchange rate. Without the ClearPath API, nothing on screen comes from OCR or a model."}
            </dd>
          </div>
        </dl>
      </Container>
    </section>
  );
}
