"use client";

import { useEffect, useRef, useState } from "react";
import { Files } from "lucide-react";
import { Button } from "@/components/ui/Button";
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
  ["Packing list", "Packages and weights of each line"],
  ["B/L or air waybill", "Its number, packages, vessel and containers"],
  ["L/C copy, if there is one", "Its number, amount and bank"],
  ["Your own records", "Importer's BIN, your AIN, the exchange rate"],
];

/** Step 1: the agent's own invoice, or the sample documents in one click. */
export function DocumentUpload() {
  const { declaration, done, reset } = useDemo();
  const [reading, setReading] = useState(false);
  const zone = useRef<HTMLDivElement>(null);
  const uploaded = declaration.kind === "upload";
  const sample = !uploaded && (reading || done.upload);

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
    setReading(false);
    reset();
    requestAnimationFrame(() => zone.current?.querySelector<HTMLElement>("input")?.focus());
  }

  return (
    <div className="flex flex-col gap-6">
      <StepTitle label={step.label} labelBn={step.labelBn}>
        {sample ? null : (
          <p>
            {uploaded
              ? "Your commercial invoice is read. Check every value on the next step."
              : "Start with the supplier’s commercial invoice. ClearPath reads it, and you check every value on the next step."}
          </p>
        )}
      </StepTitle>

      {uploaded ? (
        <LoadedInvoice declaration={declaration} />
      ) : sample ? (
        <SampleDocuments onStop={() => setReading(false)} onOwn={useOwn} />
      ) : (
        <>
          <div ref={zone}>
            <InvoiceUpload />
          </div>

          {apiBase() ? (
            <section aria-labelledby="by-hand-title">
              <h2 id="by-hand-title" className="text-base display-soft">
                You type in the rest
              </h2>
              <p className="mt-1 max-w-[64ch] text-sm text-ink-2">
                Only the commercial invoice is read. Have these at hand for the next step:
              </p>
              <dl className="mt-3 grid gap-x-6 gap-y-3 border-t border-rule pt-3 text-sm sm:grid-cols-2">
                {BY_HAND.map(([document, values]) => (
                  <div key={document}>
                    <dt className="font-medium text-ink">{document}</dt>
                    <dd className="text-ink-2">{values}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}

          <section
            aria-labelledby="sample-title"
            className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-rule pt-5"
          >
            <div className="min-w-0 flex-1 basis-[30ch]">
              <h2 id="sample-title" className="text-base display-soft">
                No invoice at hand?
              </h2>
              <p className="mt-1 text-sm text-ink-2">
                Walk through a sample consignment of six lines. Its names and numbers are fictional.
              </p>
            </div>
            <Button variant={apiBase() ? "secondary" : "primary"} onClick={() => setReading(true)}>
              <Files aria-hidden="true" />
              Use the sample documents
            </Button>
          </section>
        </>
      )}
    </div>
  );
}
