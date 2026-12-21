"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ArrowRight, Check, CircleAlert, FileCheck } from "lucide-react";
import { DeleteDeclaration } from "@/components/app/DeleteDeclaration";
import { Explain } from "@/components/app/Explain";
import { STEP_BAR } from "@/components/app/step-bar";
import { Button } from "@/components/ui/Button";
import type { UploadedDeclaration } from "@/lib/current-declaration";
import { cx } from "@/lib/cx";
import { usePageMemory } from "@/lib/demo-store";
import { stepBySlug } from "@/lib/steps";
import { issuesOf } from "@/lib/uploaded";
import { READER_NAMES } from "./readers";
import { InvoiceUpload } from "./InvoiceUpload";
import { FORWARD } from "@/components/motion/PageTransition";

function Stat({ label, value, warn }: { label: string; value: number; warn?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-ink-2">{label}</dt>
      <dd className={cx("text-2xl leading-tight display-soft tabular-nums", warn ? "text-carbon-ink" : "text-ink")}>
        {value}
      </dd>
    </div>
  );
}

/** The uploaded invoice on the Upload step: what was read, and the way on, over or out. */
export function LoadedInvoice({ declaration }: { declaration: UploadedDeclaration }) {
  const { upload } = declaration;
  const { saved } = usePageMemory();
  const [another, setAnother] = useState(false);
  const zoneId = useId();
  const actions = useRef<HTMLDivElement>(null);
  const issues = issuesOf(upload);
  const backup = issues.find((i) => i.code === "backup-reader");
  const others = issues.length - (backup ? 1 : 0);

  // Just read: the drop zone and its Cancel button are gone, so go on to what comes next. Again
  // for a second invoice, whose drop zone closes with it.
  const [shown, setShown] = useState(upload.key);
  if (shown !== upload.key) {
    setShown(upload.key);
    setAnother(false);
  }
  useEffect(() => {
    if (document.activeElement && document.activeElement !== document.body) return;
    actions.current?.querySelector<HTMLElement>("a")?.focus({ preventScroll: true });
  }, [upload.key]);

  return (
    <>
      <section aria-label="The invoice" className="flex flex-col gap-4 border-y border-rule py-5">
        <div className="flex items-start gap-3">
          <FileCheck className="mt-1 size-4 shrink-0 text-form" strokeWidth={1.5} aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <h2 className="text-lg leading-snug font-medium break-words text-ink">{upload.fileName}</h2>
            <p className="text-sm text-ink-2">Read by {READER_NAMES[upload.reader]}</p>
          </div>
        </div>
        <div role="status" className="pl-7">
          <dl className="grid grid-cols-3 gap-4 sm:max-w-md">
            <Stat label="Pages" value={upload.pages.length} />
            <Stat label="Lines" value={upload.lines.length} />
            <Stat label="To check" value={others} warn={others > 0} />
          </dl>
        </div>
        {others === 0 ? (
          <p className="flex items-start gap-2 pl-7 text-sm text-ink">
            <Check className="mt-0.5 size-4 shrink-0 text-form" strokeWidth={1.5} aria-hidden="true" />
            All fields found, sums add up
          </p>
        ) : (
          <Explain>
            <p className="pl-7 text-sm text-ink-2">
              To check: a value missing, not found on the page, or a sum that does not add up.
            </p>
          </Explain>
        )}
        {backup ? (
          <p className="ml-7 flex items-start gap-2 rounded-control border border-rule-strong bg-card px-3 py-2 text-sm text-ink">
            <CircleAlert className="mt-0.5 size-4 shrink-0 text-carbon-ink" strokeWidth={1.5} aria-hidden="true" />
            <span>
              <span className="font-medium">Backup reader used.</span> Check every value
              <Explain>
                <span className="mt-1 block text-ink-2">{backup.message}</span>
              </Explain>
            </span>
          </p>
        ) : null}
      </section>

      <div id={zoneId} hidden={!another} className="flex flex-col gap-3">
        <p className="text-sm text-ink">Replaces this invoice and your edits</p>
        {another ? <InvoiceUpload /> : null}
      </div>

      <p className="text-sm text-ink-2">
        {saved ? "Kept in this browser tab only" : "Not saved here: a reload loses it"}
      </p>

      <div ref={actions} className={STEP_BAR}>
        <Button href={stepBySlug("extract").href} transitionTypes={FORWARD}>
          Continue
          <ArrowRight aria-hidden="true" />
        </Button>
        <Button
          variant="secondary"
          onClick={() => setAnother((v) => !v)}
          aria-expanded={another}
          aria-controls={zoneId}
        >
          Upload another
        </Button>
        <DeleteDeclaration className="inline-flex h-11 items-center gap-2 rounded-control px-3 text-sm font-medium text-ink-2 transition-colors duration-150 ease-form hover:bg-raised hover:text-ink sm:ml-auto sm:h-9" />
      </div>
    </>
  );
}
