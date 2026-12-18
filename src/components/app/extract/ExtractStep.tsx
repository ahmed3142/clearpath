"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { STEP_BAR } from "@/components/app/step-bar";
import { useDemo } from "@/lib/demo-store";
import { consignment, lineItems, validations } from "@/lib/sample-data";
import { stepBySlug } from "@/lib/steps";
import { ExplainNote, StepTitle } from "@/components/app/queue/text";
import { ExtractedLines } from "./ExtractedLines";
import { InvoiceDocument, invoiceCaption } from "./InvoiceDocument";
import { UploadedExtract } from "./UploadedExtract";

const step = stepBySlug("extract");
const classify = stepBySlug("classify");

/** The two checks that only need the documents: they run at extraction. */
const CHECKS = validations.filter((v) => v.id === "invoice-sum" || v.id === "mass-packages");

function smooth(): ScrollBehavior {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
}

/**
 * Scroll the invoice viewer (not the page) until the line's region is in it: centred, or
 * only as far as the nearer edge (first render, so the letterhead stays in view above it).
 */
function revealRegion(
  viewer: HTMLElement | null,
  lineNo: number,
  align: "center" | "nearest" = "center",
  behavior: ScrollBehavior = smooth(),
) {
  const target = document.getElementById(`invoice-line-${lineNo}`);
  if (!viewer || !target) return;
  const v = viewer.getBoundingClientRect();
  const t = target.getBoundingClientRect();
  let top = viewer.scrollTop;
  let left = viewer.scrollLeft;
  if (t.top < v.top + 8 || t.bottom > v.bottom - 8) {
    if (align === "center") top += t.top + t.height / 2 - (v.top + v.height / 2);
    else top += t.top < v.top + 8 ? t.top - (v.top + 8) : t.bottom - (v.bottom - 8);
  }
  if (viewer.scrollWidth > viewer.clientWidth && (t.left < v.left || t.right > v.right)) left += t.left - v.left - 12;
  if (Math.round(top) !== viewer.scrollTop || Math.round(left) !== viewer.scrollLeft) {
    viewer.scrollTo({ top, left, behavior });
  }
}

/** Step 2: the agent's own invoice if there is one, else the sample's four documents. */
export function ExtractStep() {
  const { declaration } = useDemo();
  return declaration.kind === "upload" ? (
    // Keyed by the invoice, so nothing typed for one is left over for the next.
    <UploadedExtract key={declaration.key} declaration={declaration} />
  ) : (
    <SampleExtract />
  );
}

function SampleExtract() {
  const router = useRouter();
  const { markDone, explain } = useDemo();
  const [selected, setSelected] = useState<number>(lineItems[0].lineNo);
  const [hovered, setHovered] = useState<number | null>(null);
  const figureRef = useRef<HTMLElement>(null);
  const viewerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

  // Layout, by the width of the content area (container queries below):
  //   from 860px  invoice and list side by side, the invoice pinned (1600 wide screens)
  //   560-860px   invoice at full width in a viewer pinned above the list (1440, tablets),
  //               so a selection on either side is always in view with its match; the
  //               viewer is held to 46dvh so about three entries show under it
  //   below 560   phones: the sheet fits the width, the list follows, nothing is pinned

  /** Side by side rather than stacked. */
  function sideBySide() {
    const v = viewerRef.current?.getBoundingClientRect();
    const l = listRef.current?.getBoundingClientRect();
    return !!v && !!l && v.right <= l.left;
  }

  // The viewer is shorter than the sheet while stacked (560px and up): on first render
  // scroll it just far enough that the selected line's row shows below the letterhead.
  useEffect(() => {
    revealRegion(viewerRef.current, lineItems[0].lineNo, "nearest", "auto");
  }, []);

  /**
   * Scroll the page until the line's entry is in view: below the pinned invoice when the
   * two are stacked, below the app header when they sit side by side. On phones nothing is
   * pinned, so a selection leaves the page where the reader put it; keyboard focus still
   * brings the entry out from under the app header and the drawer bar.
   */
  function revealEntry(lineNo: number, behavior: ScrollBehavior = smooth(), focus = false) {
    const fig = figureRef.current;
    const entry = document.getElementById(`extracted-line-${lineNo}`);
    if (!fig || !entry) return;
    const style = getComputedStyle(fig);
    const pinned = style.position === "sticky";
    if (!pinned && !focus) return;
    let top: number;
    if (pinned) {
      const pinnedTop = parseFloat(style.top) || 0;
      // + the 12px card band under the pinned invoice
      top = (sideBySide() ? pinnedTop : pinnedTop + fig.offsetHeight + 12) + 8;
    } else {
      const header = document.querySelector("header");
      top = (header && getComputedStyle(header).position === "sticky" ? header.getBoundingClientRect().bottom : 0) + 8;
    }
    // Below lg the Bill of Entry drawer bar covers the bottom of the window; from lg the
    // step bar is pinned there instead.
    const bar = barRef.current;
    const barPinned = bar && getComputedStyle(bar).position === "sticky" ? bar.offsetHeight : 0;
    const bottom = window.innerHeight - (window.matchMedia("(min-width: 64rem)").matches ? 12 + barPinned : 80);
    const r = entry.getBoundingClientRect();
    let dy = 0;
    if (r.bottom > bottom) dy = r.bottom - bottom;
    if (r.top - dy < top) dy = r.top - top;
    if (Math.abs(dy) >= 1) window.scrollTo({ top: window.scrollY + dy, behavior });
  }

  /**
   * Keyboard focus on a line's button. The browser counts a button under the pinned
   * invoice (or the app header, or the drawer bar) as in view and would leave it hidden
   * there (WCAG 2.4.11), so bring the entry out, at once, as the browser's own focus
   * scrolling does. A mouse press is left to the click, which selects and reveals:
   * scrolling between press and release would lose the click.
   */
  function focusLine(lineNo: number) {
    const el = document.activeElement;
    if (!(el instanceof HTMLElement) || !el.matches(":focus-visible")) return;
    requestAnimationFrame(() => revealEntry(lineNo, "auto", true));
  }

  function selectFromList(lineNo: number) {
    setSelected(lineNo);
    revealRegion(viewerRef.current, lineNo);
    // after the entry has opened, so its notes come into view with it
    requestAnimationFrame(() => revealEntry(lineNo));
  }

  function selectFromInvoice(lineNo: number) {
    setSelected(lineNo);
    requestAnimationFrame(() => revealEntry(lineNo));
  }

  function confirm() {
    markDone("extract");
    router.push(classify.href);
  }

  return (
    <div className="flex flex-col gap-6">
      <StepTitle label={step.label} labelBn={step.labelBn}>
        <p>
          {lineItems.length} lines read from the commercial invoice and packing list. Select a line in the list or on the
          invoice to see where each value came from.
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
        {/* Flex, not grid, when stacked: a grid item's containing block is its own grid area,
            which would leave the pinned invoice no room to stay pinned over the list. While
            pinned, card-coloured bands above and below it hide the list scrolling past. */}
        <div className="flex flex-col gap-6 @min-[860px]:grid @min-[860px]:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] @min-[860px]:items-start">
          <figure
            ref={figureRef}
            className="min-w-0 bg-card @min-[560px]:sticky @min-[560px]:top-[100px] @min-[560px]:z-10 @min-[560px]:before:absolute @min-[560px]:before:inset-x-0 @min-[560px]:before:-top-4 @min-[560px]:before:h-4 @min-[560px]:before:bg-card @min-[560px]:after:absolute @min-[560px]:after:inset-x-0 @min-[560px]:after:top-full @min-[560px]:after:h-3 @min-[560px]:after:bg-card lg:@min-[560px]:top-[72px]"
          >
            <figcaption className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-xs text-ink-2">
              <span className="font-medium text-ink">{invoiceCaption}</span>
              <span>
                Sample document, fictional supplier<span className="sm:hidden">. The invoice scrolls sideways.</span>
              </span>
            </figcaption>
            <div
              ref={viewerRef}
              className="overflow-auto rounded-card bg-raised p-1.5 sm:p-2.5 @min-[560px]:max-h-[min(46dvh,640px)] @min-[860px]:max-h-[calc(100dvh-128px)]"
            >
              {/* Phones: the sheet keeps a readable size (its smallest print is 2cqw, about 11px)
                  and scrolls sideways in the viewer, like the SAD form on Bill of Entry. */}
              <div className="mx-auto max-w-[760px] max-sm:min-w-[560px]">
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
              <h2 className="text-base display-soft">Extracted lines</h2>
              <p className="text-xs text-ink-2">
                {consignment.id} · {lineItems.length} items
              </p>
            </div>
            <ExtractedLines
              selected={selected}
              hovered={hovered}
              onSelect={selectFromList}
              onHover={setHovered}
              onFocusLine={focusLine}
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
      </div>
      <div ref={barRef} className={STEP_BAR}>
        <Button onClick={confirm}>
          Looks right, classify
          <ArrowRight aria-hidden="true" />
        </Button>
        <p className="text-sm text-ink-2">Next, HS codes are suggested from the Box 31 descriptions</p>
      </div>
    </div>
  );
}
