"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, FileCheck, FileText } from "lucide-react";
import { BoxTag } from "@/components/sad/BoxTag";
import { Button } from "@/components/ui/Button";
import { useDemo } from "@/lib/demo-store";
import { consignment } from "@/lib/sample-data";
import { stepBySlug } from "@/lib/steps";
import { ExplainNote, SampleName } from "@/components/app/queue/text";
import { DOCUMENTS, PAGE_MS, PAGES, type DocId, type DocSlot } from "./documents";

type Phase = "reading" | "read";

type SlotState =
  | { kind: "queued" }
  | { kind: "reading"; page: number }
  | { kind: "read" };

/** Name inside a sentence: "commercial invoice", but "L/C copy" keeps its capitals. */
function inSentence(name: string): string {
  return /^[A-Z][a-z]/.test(name) ? name[0].toLowerCase() + name.slice(1) : name;
}

const FIRST_PAGE: Record<DocId, number> = Object.fromEntries(
  DOCUMENTS.map((d) => [d.id, PAGES.findIndex((p) => p.doc === d.id)]),
) as Record<DocId, number>;

const TOTAL_PAGES = PAGES.length;
const extract = stepBySlug("extract");

/**
 * The sample consignment's four documents being read, then what each one gives. Shown once the
 * agent has chosen the sample; everything in it comes from src/lib/sample-data.ts.
 */
export function SampleDocuments({ onStop, onOwn }: { onStop(): void; onOwn(): void }) {
  const { done, markDone, explain } = useDemo();
  const [phase, setPhase] = useState<Phase>(done.upload ? "read" : "reading");
  // Pages finished so far. -1 is a one-frame "everything queued" state, so the first
  // document's progress bar mounts empty and can fill.
  const [cursor, setCursor] = useState(-1);
  const actionsRef = useRef<HTMLDivElement>(null);
  const allRead = phase === "read" || done.upload;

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
  // old button, move it to the new one. A page load on documents already read keeps its scroll.
  const shownPhase = useRef<Phase | undefined>(phase === "read" ? phase : undefined);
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
        onStop();
      }
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [phase, onStop]);

  function skip() {
    markDone("upload");
    setCursor(TOTAL_PAGES);
    setPhase("read");
  }

  function slotState(d: DocSlot): SlotState {
    if (allRead) return { kind: "read" };
    const first = FIRST_PAGE[d.id];
    if (cursor >= first + d.pages) return { kind: "read" };
    if (cursor >= first) return { kind: "reading", page: cursor - first + 1 };
    return { kind: "queued" };
  }

  const current = phase === "reading" && cursor >= 0 && cursor < TOTAL_PAGES ? PAGES[cursor] : null;
  const currentDoc = current ? DOCUMENTS.find((d) => d.id === current.doc) : undefined;

  const status = allRead
    ? `${DOCUMENTS.length} documents read, ${TOTAL_PAGES} pages. The general boxes of the Bill of Entry draft are filled.`
    : current && currentDoc
      ? `Reading ${inSentence(currentDoc.name)}, page ${current.page} of ${currentDoc.pages}`
      : "Starting";
  // Screen readers hear the start and the end only, not every page.
  const spoken = allRead ? status : `Reading ${DOCUMENTS.length} documents, ${TOTAL_PAGES} pages`;

  return (
    <div className="flex flex-col gap-6">
      <p className="max-w-[68ch] text-ink-2">
        The four shipping documents for the sample consignment, {consignment.id}. They are fictional and were read
        beforehand. They fill the general boxes of the Bill of Entry: exporter, importer, invoice value, packages, B/L
        and L/C.
      </p>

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
          const progress = s.kind === "reading" ? s.page / d.pages : 0;
          return (
            <li
              key={d.id}
              className="flex flex-col rounded-card border border-rule bg-card p-3 sm:min-h-[196px] sm:p-4"
            >
              <div className="flex items-start gap-3">
                {s.kind === "read" ? (
                  <FileCheck className="mt-0.5 size-4 shrink-0 text-ink-2" strokeWidth={1.5} aria-hidden="true" />
                ) : (
                  <FileText className="mt-0.5 size-4 shrink-0 text-ink-3" strokeWidth={1.5} aria-hidden="true" />
                )}
                <div className="min-w-0 flex-1">
                  <h2 className="text-[15px] leading-snug font-medium text-ink">{d.name}</h2>
                  <p className="truncate text-xs text-ink-2">{d.file}</p>
                </div>
                <p className="shrink-0 pt-0.5 text-xs whitespace-nowrap text-ink-2">
                  {s.kind === "queued"
                    ? "Waiting"
                    : s.kind === "reading"
                      ? `Page ${s.page} of ${d.pages}`
                      : `Read · ${d.pages} ${d.pages === 1 ? "page" : "pages"}`}
                </p>
              </div>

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
                <p className="mt-3 border-t border-rule pt-2.5 text-xs text-ink-2">{d.explain}</p>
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
        ) : (
          <Button variant="secondary" onClick={skip}>
            Skip
          </Button>
        )}
        <p className="min-w-0 flex-1 basis-[28ch] text-sm text-ink-2" aria-hidden="true">
          {status}
        </p>
        <p className="sr-only" aria-live="polite">
          {spoken}
        </p>
        {allRead ? (
          <Button variant="quiet" onClick={onOwn}>
            Upload your own invoice instead
          </Button>
        ) : null}
      </div>
    </div>
  );
}
