"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, CircleAlert, Info } from "lucide-react";
import { Explain } from "@/components/app/Explain";
import { ExplainNote, StepTitle } from "@/components/app/queue/text";
import { STEP_BAR } from "@/components/app/step-bar";
import { READER_NAMES } from "@/components/app/upload/readers";
import { Button } from "@/components/ui/Button";
import type { HeaderField, Issue } from "@/lib/api/extract";
import type { UploadedDeclaration } from "@/lib/current-declaration";
import { useDemo, usePageMemory } from "@/lib/demo-store";
import { cx } from "@/lib/cx";
import { groupWestern, type SourceRef } from "@/lib/sample-data";
import { stepBySlug } from "@/lib/steps";
import { cifSum, classifiable, fobSum, headerId, issuesOf, lineId, lineOfId, LINES_ID, type Sum } from "@/lib/uploaded";
import { ACTIVE_ID, hasPictures, PageViewer } from "./PageViewer";
import { MORE_BOXES_ID, ShipmentForm } from "./ShipmentForm";
import { PackingGrid, UploadedLines } from "./UploadedLines";
import { ValueField } from "./ValueField";
import { FORWARD } from "@/components/motion/PageTransition";

const step = stepBySlug("extract");
const classify = stepBySlug("classify");

/** The invoice's own fields, and the SAD boxes they land in. */
const INVOICE: { field: HeaderField; box?: string; label?: string }[] = [
  { field: "number", box: "44", label: "Number" },
  { field: "date", box: "44", label: "Date" },
  { field: "incoterm", box: "20" },
  { field: "namedPlace", box: "20", label: "Named place" },
  { field: "currency" },
];
const TOTALS: { field: HeaderField; label: string }[] = [
  { field: "fobTotalUsd", label: "FOB total" },
  { field: "freightUsd", label: "Freight" },
  { field: "insuranceUsd", label: "Insurance" },
  { field: "cifTotalUsd", label: "CIF total" },
];

/** Keeps a focused field out from under the pinned pages above it and the step bar below. */
const CLEAR_OF_PINNED =
  "[&_:is(input,textarea,button)]:scroll-mt-24 [&_:is(input,textarea,button)]:scroll-mb-24 @min-[560px]:[&_:is(input,textarea,button)]:scroll-mt-[calc(min(46dvh,640px)+160px)] @min-[860px]:[&_:is(input,textarea,button)]:scroll-mt-24";

/** Scroll the pages, not the window, until an element on them is in view. */
function revealOnPage(viewer: HTMLElement | null, id: string) {
  const target = document.getElementById(id);
  if (!viewer || !target) return;
  const v = viewer.getBoundingClientRect();
  const t = target.getBoundingClientRect();
  const hidden = t.top < v.top + 8 || t.bottom > v.bottom - 8 || t.left < v.left || t.right > v.right;
  if (!hidden) return;
  viewer.scrollTo({
    top: viewer.scrollTop + t.top + t.height / 2 - (v.top + v.height / 2),
    left: viewer.scrollLeft + t.left - v.left - 12,
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
  });
}

/** A sum that agrees. One that does not is told next to its total. */
function Agrees({ sum, children }: { sum: Sum | undefined; children: string }) {
  if (!sum?.agrees) return null;
  return (
    <p className="flex items-start gap-1.5 text-xs text-ink-2 tabular-nums">
      <Check className="size-4 shrink-0 text-form" strokeWidth={1.5} aria-hidden="true" />
      {children} {groupWestern(sum.workedOut, 2)}
    </p>
  );
}

/** Where to look: shown above the fields, each with its own note beside it as well. */
function issueTarget(i: Issue): string | undefined {
  if (i.code === "no-lines") return LINES_ID;
  if (i.lineNo !== null) return lineId(i.lineNo, (i.field ?? "rawText") as never);
  return i.field === null ? undefined : headerId(i.field as HeaderField);
}

/** Step 2 for an uploaded invoice: check and correct what was read, and add what it does not say. */
export function UploadedExtract({ declaration }: { declaration: UploadedDeclaration }) {
  const router = useRouter();
  const { markDone, setHeader, setLine, addLine, removeLine, setDetail } = useDemo();
  const { pageImages, saved } = usePageMemory();
  const { upload, problems } = declaration;
  const [selected, setSelected] = useState<number | null>(upload.lines[0]?.lineNo ?? null);
  const [active, setActive] = useState<SourceRef | null>(null);
  // Asked to show what is missing: by a link from a later step, or by the button in the step bar.
  const [strict, setStrict] = useState(false);
  const viewer = useRef<HTMLDivElement>(null);
  const pictures = hasPictures(upload, pageImages);

  const issues = issuesOf(upload);
  const backup = issues.find((i) => i.code === "backup-reader");
  // Findings about the whole document. Every other one is told at its field.
  const general = issues.filter((i) => i !== backup && i.field === null && i.lineNo === null && i.code !== "no-lines");
  const toCheck = issues.filter((i) => issueTarget(i) !== undefined);

  /** Open whatever holds a field, then put the focus in it. */
  const goTo = useCallback((id: string) => {
    setStrict(true);
    const line = lineOfId(id);
    if (line !== undefined) setSelected(line);
    // After the line has opened.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const field = document.getElementById(id);
        const more = document.getElementById(MORE_BOXES_ID);
        if (field && more instanceof HTMLDetailsElement && more.contains(field)) more.open = true;
        field?.focus();
        if (id === LINES_ID) field?.scrollIntoView({ block: "center" });
      }),
    );
  }, []);

  // A later step links to the field it needs.
  useEffect(() => {
    const follow = () => {
      const id = window.location.hash.slice(1);
      if (id.startsWith("f-")) goTo(id);
    };
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, [goTo]);

  useEffect(() => {
    if (active) revealOnPage(viewer.current, ACTIVE_ID);
  }, [active]);

  function select(lineNo: number | null) {
    setSelected(lineNo);
    setActive(null);
    if (lineNo === null) return;
    revealOnPage(viewer.current, `page-line-${lineNo}`);
    // The line above closed, which may have moved this one under the pinned page. Bring its last
    // control into view, then its first, which matters more if both do not fit.
    requestAnimationFrame(() => {
      const controls = [...document.querySelectorAll(`#extracted-line-${lineNo} button`)];
      controls.at(-1)?.scrollIntoView({ block: "nearest" });
      controls[0]?.scrollIntoView({ block: "nearest" });
    });
  }

  function selectOnPage(lineNo: number) {
    setSelected(lineNo);
    setActive(null);
    requestAnimationFrame(() => document.getElementById(lineId(lineNo, "rawText"))?.focus());
  }

  function add() {
    const lineNo = Math.max(0, ...upload.lines.map((l) => l.lineNo)) + 1;
    addLine();
    setSelected(lineNo);
    requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById(lineId(lineNo, "rawText"))?.focus()));
  }

  function remove(lineNo: number) {
    removeLine(lineNo);
    setSelected(null);
    requestAnimationFrame(() => document.getElementById(LINES_ID)?.focus());
  }

  function goOn() {
    markDone("extract");
    router.push(classify.href, { transitionTypes: FORWARD });
  }

  const header = (field: HeaderField) => ({
    id: headerId(field),
    field,
    cell: upload.header[field],
    issues: issues.filter((i) => i.lineNo === null && i.field === field),
    problem: problems.find((p) => p.id === headerId(field)),
    strict,
    onChange: (value: string | number | null) => setHeader(field, value),
    onFocus: () => setActive(upload.header[field].source),
  });
  const lines = {
    declaration,
    issues,
    selected,
    strict,
    onSelect: select,
    onChange: setLine,
    onFocusValue: (source: SourceRef | null, lineNo: number) => {
      setActive(source);
      setSelected(lineNo);
    },
    onAdd: add,
    onRemove: remove,
  };
  const ready = classifiable(upload);
  const pages = upload.pages.length;

  return (
    <div className="flex flex-col gap-6">
      <StepTitle label={step.label} labelBn={step.labelBn}>
        <p>
          Check each value against the invoice
          <Explain>. ClearPath flags a sum that does not add up, but never changes a value.</Explain>
        </p>
      </StepTitle>

      {backup ? (
        <p role="note" className="flex items-start gap-2 rounded-control border border-rule-strong bg-card px-3 py-2 text-sm text-ink">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-carbon-ink" strokeWidth={1.5} aria-hidden="true" />
          <span>
            <span className="font-medium text-carbon-ink">Backup reader used.</span> Check every value
            <Explain>
              <span className="mt-1 block text-ink-2">{backup.message}</span>
            </Explain>
          </span>
        </p>
      ) : null}
      {general.map((i) => (
        <p key={i.message} className="flex items-start gap-2 text-sm text-ink">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-carbon-ink" strokeWidth={1.5} aria-hidden="true" />
          {i.message}
        </p>
      ))}
      {saved ? null : (
        <p className="flex items-start gap-2 text-sm text-ink">
          <Info className="mt-0.5 size-4 shrink-0 text-ink-3" strokeWidth={1.5} aria-hidden="true" />
          Not saved here: a reload loses it
        </p>
      )}

      <Explain>
        <ExplainNote title="What a Bill of Entry box is">
          <p>
            The Bill of Entry is the import declaration you file in ASYCUDA World, laid out as the numbered boxes of the
            SAD form. Each invoice line becomes one item on it. The small tag next to a value is the box it goes into.
          </p>
        </ExplainNote>
      </Explain>

      <div className="@container">
        {/* Without the page pictures (after a reload) the values take the full width. */}
        <div
          className={cx(
            "flex flex-col gap-6",
            pictures && "@min-[860px]:grid @min-[860px]:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] @min-[860px]:items-start",
          )}
        >
          {pictures ? (
            <figure className="min-w-0 bg-card @min-[560px]:sticky @min-[560px]:top-[100px] @min-[560px]:z-10 @min-[560px]:before:absolute @min-[560px]:before:inset-x-0 @min-[560px]:before:-top-4 @min-[560px]:before:h-4 @min-[560px]:before:bg-card @min-[560px]:after:absolute @min-[560px]:after:inset-x-0 @min-[560px]:after:top-full @min-[560px]:after:h-3 @min-[560px]:after:bg-card lg:@min-[560px]:top-[72px]">
              <figcaption className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-xs text-ink-2">
                <span className="min-w-0 font-medium break-words text-ink">{upload.fileName}</span>
                <span>
                  {pages} {pages === 1 ? "page" : "pages"} · read by {READER_NAMES[upload.reader]}
                </span>
              </figcaption>
              <PageViewer
                ref={viewer}
                declaration={declaration}
                images={pageImages}
                selected={selected}
                active={active}
                onSelect={selectOnPage}
              />
            </figure>
          ) : (
            <p className="flex items-start gap-2 rounded-card bg-paper px-4 py-3 text-sm text-ink">
              <Info className="mt-0.5 size-4 shrink-0 text-ink-3" strokeWidth={1.5} aria-hidden="true" />
              <span className="min-w-0">
                <span className="font-medium break-words">{upload.fileName}</span>
                <span className="block text-ink-2">Pages are not kept after a reload. Check against your copy</span>
              </span>
            </p>
          )}

          <div className={`flex min-w-0 flex-col gap-6 ${CLEAR_OF_PINNED}`}>
            {toCheck.length > 0 ? (
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <CircleAlert className="size-4 shrink-0 text-carbon-ink" strokeWidth={1.5} aria-hidden="true" />
                  {toCheck.length} to check
                </span>
                <button
                  type="button"
                  onClick={() => goTo(issueTarget(toCheck[0]) as string)}
                  className="font-medium underline decoration-rule-strong hover:decoration-ink"
                >
                  Go to first
                </button>
              </p>
            ) : null}
            <section aria-labelledby="invoice-title" className="@container flex flex-col gap-3">
              <h2 id="invoice-title" className="text-lg display-soft">
                Invoice
              </h2>
              <div className="grid grid-cols-2 items-start gap-x-4 gap-y-3 @min-[560px]:grid-cols-3 @min-[800px]:grid-cols-5">
                {INVOICE.map(({ field, ...more }) => (
                  <ValueField key={field} {...header(field)} {...more} />
                ))}
              </div>
            </section>

            <UploadedLines {...lines} />

            <section aria-labelledby="totals-title" className="@container flex flex-col gap-3">
              <h2 id="totals-title" className="text-lg display-soft">
                Totals, USD
              </h2>
              <div className="grid grid-cols-2 items-start gap-x-4 gap-y-3 @min-[560px]:grid-cols-4">
                {TOTALS.map(({ field, label }) => (
                  <ValueField key={field} {...header(field)} label={label} />
                ))}
              </div>
              <Agrees sum={fobSum(upload)}>Lines add up to FOB</Agrees>
              <Agrees sum={cifSum(upload)}>FOB, freight and insurance add up to CIF</Agrees>
            </section>
          </div>
        </div>
      </div>

      <div className="empty:hidden border-t border-rule pt-5 [&_input]:scroll-mt-24 [&_input]:scroll-mb-24">
        <PackingGrid {...lines} />
      </div>
      <div className="border-t border-rule pt-5 [&_:is(input,select)]:scroll-mt-24 [&_:is(input,select)]:scroll-mb-24">
        <ShipmentForm details={upload.details} strict={strict} onChange={setDetail} />
      </div>

      <div className={STEP_BAR}>
        <Button onClick={goOn} disabled={!ready}>
          Classify lines
          <ArrowRight aria-hidden="true" />
        </Button>
        <p className="min-w-0 flex-1 basis-[28ch] text-sm text-ink-2" aria-live="polite">
          {problems.length === 0 ? (
            "Everything is filled in"
          ) : (
            <>
              {problems.length} {problems.length === 1 ? "detail" : "details"} still needed
              <Explain> for duty, permits and the Bill of Entry</Explain>
              {ready ? null : ". Every line needs a description"}
              {" · "}
              <button
                type="button"
                onClick={() => goTo(problems[0].id)}
                className="font-medium text-ink underline decoration-rule-strong hover:decoration-ink"
              >
                Go to first
              </button>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
