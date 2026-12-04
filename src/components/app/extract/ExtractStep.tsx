"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useDemo } from "@/lib/demo-store";
import { consignment, lineItems, validations } from "@/lib/sample-data";
import { stepBySlug } from "@/lib/steps";
import { ExplainNote, StepTitle } from "@/components/app/queue/text";
import { ExtractedLines } from "./ExtractedLines";
import { InvoiceDocument, invoiceCaption } from "./InvoiceDocument";

const step = stepBySlug("extract");
const classify = stepBySlug("classify");

/** The two checks that only need the documents: they run at extraction. */
const CHECKS = validations.filter((v) => v.id === "invoice-sum" || v.id === "mass-packages");

export function ExtractStep() {
  const router = useRouter();
  const { markDone, explain } = useDemo();
  const [selected, setSelected] = useState<number>(lineItems[0].lineNo);
  const [hovered, setHovered] = useState<number | null>(null);
  const viewerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  /** Side by side (wide content area) rather than stacked. */
  function sideBySide() {
    const v = viewerRef.current?.getBoundingClientRect();
    const l = listRef.current?.getBoundingClientRect();
    return !!v && !!l && v.right <= l.left;
  }

  function behavior(): ScrollBehavior {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
  }

  // From the list: on a narrow screen the sheet scrolls sideways inside its viewer, so
  // bring the highlighted row into that viewer. The page itself does not jump.
  function selectFromList(lineNo: number) {
    setSelected(lineNo);
    const viewer = viewerRef.current;
    const target = document.getElementById(`invoice-line-${lineNo}`);
    if (viewer && target && viewer.scrollWidth > viewer.clientWidth) {
      viewer.scrollTo({ left: Math.max(0, target.offsetLeft - 16), behavior: behavior() });
    }
  }

  // From the invoice: with the two side by side, make sure the line's entry is on screen.
  function selectFromInvoice(lineNo: number) {
    setSelected(lineNo);
    if (!sideBySide()) return;
    document.getElementById(`extracted-line-${lineNo}`)?.scrollIntoView({ block: "nearest", behavior: behavior() });
  }

  function confirm() {
    markDone("extract");
    router.push(classify.href);
  }

  return (
    <div className="flex flex-col gap-6">
      <StepTitle label={step.label} labelBn={step.labelBn}>
        <p>
          {lineItems.length} lines read from the commercial invoice and packing list. Select a line on either side to
          see where each value came from.
        </p>
      </StepTitle>

      {explain ? (
        <div className="grid gap-3 md:grid-cols-2">
          <ExplainNote title="What a Bill of Entry box is">
            <p>
              The Bill of Entry is the import declaration you file in ASYCUDA World, laid out as the numbered boxes of the
              SAD form. Each invoice line becomes one item on it. The small tag next to a value is the box it goes into:
              31 is the description of goods, 34 the country of origin, 38 the net weight and 42 the item price.
            </p>
          </ExplainNote>
          <ExplainNote title="What an HS code is">
            <p>
              The Harmonized System code names what an item is for customs. Bangladesh uses 8 digits, such as 8517.62.30
              for a Wi-Fi router. The code sets the duty and decides which permits apply. The next step suggests codes from
              the Box 31 descriptions, and you confirm each one.
            </p>
          </ExplainNote>
        </div>
      ) : null}

      <div className="@container">
        <div className="grid gap-6 @min-[680px]:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] @min-[680px]:items-start">
          <figure className="min-w-0 @min-[680px]:sticky @min-[680px]:top-[72px]">
            <figcaption className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-xs text-ink-2">
              <span className="font-medium text-ink">{invoiceCaption}</span>
              <span>Sample document, fictional supplier</span>
            </figcaption>
            <div ref={viewerRef} className="overflow-x-auto rounded-card bg-raised p-2.5">
              <div className="mx-auto max-w-[560px] min-w-[400px]">
                <InvoiceDocument
                  selected={selected}
                  hovered={hovered}
                  onSelect={selectFromInvoice}
                  onHover={setHovered}
                />
              </div>
            </div>
          </figure>

          <div ref={listRef} className="min-w-0">
            <div className="mb-2 flex items-baseline justify-between gap-3">
              <h2 className="text-base font-semibold [font-stretch:112%]">Extracted lines</h2>
              <p className="text-xs text-ink-2">
                {consignment.id} · {lineItems.length} items
              </p>
            </div>
            <ExtractedLines
              selected={selected}
              hovered={hovered}
              onSelect={selectFromList}
              onHover={setHovered}
              explain={explain}
            />
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-5 border-t border-rule pt-5">
        <ul className="grid gap-3 md:grid-cols-2">
          {CHECKS.map((c) => (
            <li key={c.id} className="flex gap-2.5">
              <Check className="mt-0.5 size-4 shrink-0 text-ink-2" strokeWidth={1.5} aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">
                  {c.title}
                  <span className="sr-only">: passed</span>
                </p>
                <p className="text-xs text-ink-2">{c.detail}</p>
              </div>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button onClick={confirm}>
            Looks right, classify
            <ArrowRight aria-hidden="true" />
          </Button>
          <p className="text-sm text-ink-2">Next, HS codes are suggested from the Box 31 descriptions</p>
        </div>
      </div>
    </div>
  );
}
