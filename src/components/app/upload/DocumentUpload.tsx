"use client";

import { useEffect, useRef } from "react";
import { Explain } from "@/components/app/Explain";
import { StepTitle } from "@/components/app/queue/text";
import { apiBase } from "@/lib/api/client";
import { useDemo } from "@/lib/demo-store";
import { stepBySlug } from "@/lib/steps";
import { InvoiceUpload } from "./InvoiceUpload";
import { LoadedInvoice } from "./LoadedInvoice";
import { SampleDocuments } from "./SampleDocuments";

const step = stepBySlug("upload");

/** What the invoice does not say, and where the agent finds it. */
const BY_HAND: [string, string][] = [
  ["Packing list", "Packages, weights per line"],
  ["B/L or air waybill", "Number, packages, vessel, containers"],
  ["L/C copy", "Number, amount, bank"],
  ["Your records", "BIN, AIN, exchange rate"],
];

/** Step 1: the agent's own invoice, or the sample documents in one click. */
export function DocumentUpload() {
  const { declaration, done, reset } = useDemo();
  const zone = useRef<HTMLDivElement>(null);
  const uploaded = declaration.kind === "upload";
  // The demo: entered from the homepage, which marks its upload done.
  const sample = !uploaded && done.upload;
  const live = !!apiBase();

  // A file dropped beside the drop zone must not navigate the tab away from the declaration.
  useEffect(() => {
    const stop = (e: Event) => e.preventDefault();
    window.addEventListener("dragover", stop);
    window.addEventListener("drop", stop);
    return () => {
      window.removeEventListener("dragover", stop);
      window.removeEventListener("drop", stop);
    };
  }, []);

  function useOwn() {
    reset();
    requestAnimationFrame(() => zone.current?.querySelector<HTMLElement>("input")?.focus());
  }

  return (
    <div className="flex flex-col gap-6">
      <StepTitle label={step.label} labelBn={step.labelBn} />

      {uploaded ? (
        <LoadedInvoice declaration={declaration} />
      ) : sample ? (
        <SampleDocuments onOwn={useOwn} />
      ) : (
        <>
          <div ref={zone}>
            <InvoiceUpload />
          </div>

          {live ? (
            <section aria-labelledby="by-hand-title" className="flex flex-col gap-2">
              <h2 id="by-hand-title" className="text-base font-medium text-ink">
                Have these ready
              </h2>
              <Explain>
                <p className="text-sm text-ink-2">Only the invoice is read. You type in the rest on the next step.</p>
              </Explain>
              <dl className="grid border-t border-rule text-sm sm:grid-cols-2 sm:gap-x-8">
                {BY_HAND.map(([document, values]) => (
                  <div
                    key={document}
                    className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-rule py-2.5"
                  >
                    <dt className="text-ink">{document}</dt>
                    <dd className="text-ink-2">{values}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
