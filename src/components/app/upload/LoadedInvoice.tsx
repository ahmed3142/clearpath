"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ArrowRight, CircleAlert, FileCheck } from "lucide-react";
import { DeleteDeclaration } from "@/components/app/DeleteDeclaration";
import { Button } from "@/components/ui/Button";
import type { UploadedDeclaration } from "@/lib/current-declaration";
import { usePageMemory } from "@/lib/demo-store";
import { stepBySlug } from "@/lib/steps";
import { issuesOf } from "@/lib/uploaded";
import { READER_NAMES } from "./readers";
import { InvoiceUpload } from "./InvoiceUpload";

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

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
    <div className="flex flex-col gap-5">
      <section aria-label="The invoice" className="rounded-card border border-rule bg-card p-4">
        <div className="flex items-start gap-3">
          <FileCheck className="mt-0.5 size-4 shrink-0 text-ink-2" strokeWidth={1.5} aria-hidden="true" />
          <div className="min-w-0 flex-1 text-sm">
            <h2 className="text-[15px] leading-snug font-medium break-words text-ink">{upload.fileName}</h2>
            <p className="text-ink-2" role="status">
              {plural(upload.pages.length, "page")}, {plural(upload.lines.length, "line")}. Read by{" "}
              {READER_NAMES[upload.reader]}.
            </p>
            <p className="mt-1 text-ink">
              {others === 0
                ? "Every field was found and the sums add up. Check the values all the same."
                : `${plural(others, "thing")} to check: a value missing, not found on the page, or a sum that does not add up.`}
            </p>
          </div>
        </div>
        {backup ? (
          <p className="mt-3 flex items-start gap-2 rounded-control bg-carbon-tint px-3 py-2 text-sm text-ink">
            <CircleAlert className="mt-0.5 size-4 shrink-0 text-carbon-ink" strokeWidth={1.5} aria-hidden="true" />
            <span>{backup.message}</span>
          </p>
        ) : null}
      </section>

      <div ref={actions} className="flex flex-wrap items-center gap-2">
        <Button href={stepBySlug("extract").href}>
          Continue to extraction
          <ArrowRight aria-hidden="true" />
        </Button>
        <Button
          variant="secondary"
          onClick={() => setAnother((v) => !v)}
          aria-expanded={another}
          aria-controls={zoneId}
        >
          Upload another invoice
        </Button>
        <DeleteDeclaration className="inline-flex h-11 items-center gap-2 rounded-control px-3 text-sm font-medium text-ink-2 transition-colors duration-150 ease-form hover:bg-raised hover:text-ink sm:h-9" />
      </div>

      <div id={zoneId} hidden={!another} className="flex flex-col gap-3">
        <p className="text-sm text-ink">
          Reading another invoice replaces this one, with your corrections, details and confirmed codes.
        </p>
        {another ? <InvoiceUpload /> : null}
      </div>

      <p className="max-w-[64ch] text-sm text-ink-2">
        {saved
          ? "This declaration is kept in this browser tab only. Delete it here when you are done."
          : "This browser could not keep a copy of this declaration. A reload will lose it, so finish it in one go."}
      </p>
    </div>
  );
}
