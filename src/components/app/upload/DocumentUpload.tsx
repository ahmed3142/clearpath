"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";
import { ArrowRight, FileCheck, FileText, Files, Info } from "lucide-react";
import { BoxTag } from "@/components/sad/BoxTag";
import { Button } from "@/components/ui/Button";
import { useDemo } from "@/lib/demo-store";
import { consignment } from "@/lib/sample-data";
import { stepBySlug } from "@/lib/steps";
import { cx } from "@/lib/cx";
import { ExplainNote, SampleName, StepTitle } from "@/components/app/queue/text";
import { DOCUMENTS, PAGE_MS, PAGES, type DocId, type DocSlot } from "./documents";

type Phase = "idle" | "reading" | "read";

type SlotState =
  | { kind: "empty" }
  | { kind: "queued" }
  | { kind: "reading"; page: number }
  | { kind: "read" };

/** Name inside a sentence: "commercial invoice", but "LC copy" keeps its capitals. */
function inSentence(name: string): string {
  return name[1] === name[1].toLowerCase() ? name[0].toLowerCase() + name.slice(1) : name;
}

const FIRST_PAGE: Record<DocId, number> = Object.fromEntries(
  DOCUMENTS.map((d) => [d.id, PAGES.findIndex((p) => p.doc === d.id)]),
) as Record<DocId, number>;

const TOTAL_PAGES = PAGES.length;
const step = stepBySlug("upload");
const extract = stepBySlug("extract");

export function DocumentUpload() {
  const { done, markDone, explain } = useDemo();
  const [localPhase, setPhase] = useState<Phase>("idle");
  // Pages finished so far. -1 is a one-frame "everything queued" state, so the first
  // document's progress bar mounts empty and can fill.
  const [cursor, setCursor] = useState(-1);
  const [dragOver, setDragOver] = useState<DocId | null>(null);
  const [notice, setNotice] = useState<DocId | null>(null);
  const actionsRef = useRef<HTMLDivElement>(null);

  // "Reset demo" (app header) clears done.upload but cannot reach this page's local state.
  // A finished read that the store no longer has counts as idle, so the slots empty again.
  const phase: Phase = localPhase === "read" && !done.upload ? "idle" : localPhase;
  const allRead = phase === "read" || (phase === "idle" && done.upload);

  // Reading timeline: one page every PAGE_MS, about 2.5 s for the set.
  useEffect(() => {
    if (phase !== "reading") return;
    const t = window.setTimeout(
      () => {
        const next = cursor + 1;
        if (next >= TOTAL_PAGES) {
          markDone("upload");
          setCursor(TOTAL_PAGES);
          setPhase("read");
        } else {
          setCursor(next);
        }
      },
      cursor < 0 ? 20 : PAGE_MS,
    );
    return () => window.clearTimeout(t);
  }, [phase, cursor, markDone]);

  // The action button is swapped as the phase changes; if focus fell to the body with the
  // old button, move it to the new one. Not on first render, so a page load keeps its scroll.
  const shownPhase = useRef(phase);
  useEffect(() => {
    if (shownPhase.current === phase) return;
    shownPhase.current = phase;
    if (document.activeElement && document.activeElement !== document.body) return;
    actionsRef.current?.querySelector<HTMLElement>("a, button")?.focus();
  }, [phase]);

  // "Reset demo" while the pages are being read: stop, so the timer cannot mark upload done
  // after the reset. The store has no reset event (a fresh session does not change it at
  // all), so listen for the header button's click itself.
  useEffect(() => {
    if (phase !== "reading") return;
    const onClick = (e: MouseEvent) => {
      const button = e.target instanceof Element ? e.target.closest("button") : null;
      if (button?.textContent?.includes("Reset demo")) {
        setCursor(-1);
        setPhase("idle");
      }
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [phase]);

  // A file dropped beside a slot must not navigate the tab away from the demo.
  useEffect(() => {
    const stop = (e: Event) => e.preventDefault();
    window.addEventListener("dragover", stop);
    window.addEventListener("drop", stop);
    return () => {
      window.removeEventListener("dragover", stop);
      window.removeEventListener("drop", stop);
    };
  }, []);

  function start() {
    setNotice(null);
    setCursor(-1);
    setPhase("reading");
  }

  function skip() {
    markDone("upload");
    setCursor(TOTAL_PAGES);
    setPhase("read");
  }

  function slotState(d: DocSlot): SlotState {
    if (allRead) return { kind: "read" };
    if (phase === "idle") return { kind: "empty" };
    const first = FIRST_PAGE[d.id];
    if (cursor >= first + d.pages) return { kind: "read" };
    if (cursor >= first) return { kind: "reading", page: cursor - first + 1 };
    return { kind: "queued" };
  }

  const current = phase === "reading" && cursor >= 0 && cursor < TOTAL_PAGES ? PAGES[cursor] : null;
  const currentDoc = current ? DOCUMENTS.find((d) => d.id === current.doc) : undefined;

  let status: string;
  if (allRead) {
    status = `${DOCUMENTS.length} documents read, ${TOTAL_PAGES} pages. The general boxes of the Bill of Entry draft are filled.`;
  } else if (phase === "reading") {
    status =
      current && currentDoc
        ? `Reading ${inSentence(currentDoc.name)}, page ${current.page} of ${currentDoc.pages}`
        : "Starting";
  } else {
    status = `${DOCUMENTS.length} documents, ${TOTAL_PAGES} pages. Round 1 reads only this sample set.`;
  }
  // Screen readers hear the start and the end only, not every page.
  const spoken = phase === "reading" ? `Reading ${DOCUMENTS.length} documents, ${TOTAL_PAGES} pages` : status;

  const dropProps = (id: DocId) => ({
    onDragOver: (e: DragEvent) => {
      e.preventDefault();
      if (dragOver !== id) setDragOver(id);
    },
    onDragLeave: (e: DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragOver(null);
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      setDragOver(null);
      setNotice(id);
    },
  });

  return (
    <div className="flex flex-col gap-6">
      <StepTitle label={step.label} labelBn={step.labelBn}>
        <p>
          The four shipping documents for {consignment.id}. ClearPath reads every page and fills the general boxes of
          the Bill of Entry: exporter, importer, invoice value, packages, B/L and LC.
        </p>
      </StepTitle>

      {explain ? (
        <ExplainNote title="What a Bill of Entry box is">
          <p>
            The Bill of Entry is the import declaration you file in ASYCUDA World. It follows the numbered boxes of the
            SAD form. A small tag such as <BoxTag n={22} /> next to a value is the box it goes into.
          </p>
        </ExplainNote>
      ) : null}

      <ul className="grid gap-2 sm:grid-cols-2 sm:gap-3">
        {DOCUMENTS.map((d) => {
          const s = slotState(d);
          const empty = s.kind === "empty";
          const over = empty && dragOver === d.id;
          const progress = s.kind === "reading" ? s.page / d.pages : 0;
          return (
            <li
              key={d.id}
              {...(empty ? dropProps(d.id) : {})}
              className={cx(
                "rounded-card border p-3 transition-[border-color,background-color] duration-150 ease-form sm:min-h-[196px] sm:p-4",
                // Phones: an empty slot is one row (name, then "Choose file"), so the sample
                // documents action stays near the first screen. From sm: the drop zone.
                empty
                  ? "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 sm:flex sm:flex-col sm:items-stretch"
                  : "flex flex-col",
                empty
                  ? over
                    ? "border-dashed border-form bg-form-tint/50"
                    : "border-dashed border-rule-strong bg-paper"
                  : "border-rule bg-card",
              )}
            >
              <div className="flex items-start gap-3">
                {s.kind === "read" ? (
                  <FileCheck className="mt-0.5 size-[18px] shrink-0 text-ink-2" strokeWidth={1.5} aria-hidden="true" />
                ) : (
                  <FileText className="mt-0.5 size-[18px] shrink-0 text-ink-3" strokeWidth={1.5} aria-hidden="true" />
                )}
                <div className="min-w-0 flex-1">
                  <h2 className="text-[15px] leading-snug font-medium text-ink">{d.name}</h2>
                  <p className="truncate text-xs text-ink-2">{empty ? "PDF, scan or phone photo" : d.file}</p>
                </div>
                <p className="shrink-0 pt-0.5 text-xs whitespace-nowrap text-ink-2">
                  {s.kind === "queued"
                    ? "Waiting"
                    : s.kind === "reading"
                      ? `Page ${s.page} of ${d.pages}`
                      : s.kind === "read"
                        ? `Read · ${d.pages} ${d.pages === 1 ? "page" : "pages"}`
                        : null}
                </p>
              </div>

              {empty ? (
                <div className="contents sm:flex sm:flex-1 sm:flex-col sm:items-center sm:justify-center sm:gap-2 sm:py-4 sm:text-center">
                  <p className="hidden text-sm text-ink-2 sm:block">Drop the file here, or</p>
                  <label className="inline-flex h-8 shrink-0 cursor-pointer items-center rounded-control border border-rule-strong bg-card px-3 text-sm font-medium text-ink transition-[border-color,color] duration-150 ease-form hover:border-form/50 hover:text-form-ink has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-form">
                    Choose file
                    <input
                      type="file"
                      accept="application/pdf,image/*"
                      className="sr-only"
                      aria-label={`Choose the ${inSentence(d.name)} file`}
                      onChange={(e) => {
                        if (e.currentTarget.files?.length) setNotice(d.id);
                        e.currentTarget.value = "";
                      }}
                    />
                  </label>
                  {notice === d.id ? (
                    <p
                      className="col-span-2 mt-3 flex items-start gap-1.5 text-left text-xs text-ink-2 sm:mt-0 sm:max-w-[34ch]"
                      role="status"
                    >
                      <Info className="mt-px size-4 shrink-0 text-ink-2" strokeWidth={1.5} aria-hidden="true" />
                      This prototype reads only the sample documents. Use them below to continue.
                    </p>
                  ) : null}
                </div>
              ) : null}

              {s.kind === "queued" || s.kind === "reading" ? (
                <div className="mt-auto pt-6">
                  <div className="h-1 overflow-hidden rounded-full bg-raised" aria-hidden="true">
                    <div
                      className="h-full rounded-full bg-form transition-[width] ease-form"
                      style={{ width: `${progress * 100}%`, transitionDuration: `${PAGE_MS}ms` }}
                    />
                  </div>
                </div>
              ) : null}

              {s.kind === "read" ? (
                <div className="mt-3 flex flex-1 flex-col gap-2.5">
                  <ul className="flex flex-col gap-2">
                    {d.found.map((f) => (
                      <li key={f.box} className="flex animate-box-in items-start gap-2">
                        <BoxTag n={f.box} className="mt-px" />
                        <span className="min-w-0">
                          <span className="block text-sm leading-snug font-medium text-ink">
                            <SampleName value={f.value} />
                          </span>
                          {f.sub ? <span className="block text-xs text-ink-2">{f.sub}</span> : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {d.note ? <p className="text-xs text-ink-2">{d.note}</p> : null}
                </div>
              ) : null}

              {explain ? (
                <p className="col-span-2 mt-3 border-t border-rule pt-2.5 text-xs text-ink-2">{d.explain}</p>
              ) : null}
            </li>
          );
        })}
      </ul>

      <div ref={actionsRef} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-rule pt-5">
        {allRead ? (
          <Button href={extract.href}>
            Continue to extraction
            <ArrowRight aria-hidden="true" />
          </Button>
        ) : phase === "reading" ? (
          <Button variant="secondary" onClick={skip}>
            Skip
          </Button>
        ) : (
          <Button onClick={start}>
            <Files aria-hidden="true" />
            Use the sample documents
          </Button>
        )}
        <p className="min-w-0 flex-1 basis-[28ch] text-sm text-ink-2" aria-hidden="true">
          {status}
        </p>
        <p className="sr-only" aria-live="polite">
          {spoken}
        </p>
      </div>
    </div>
  );
}
