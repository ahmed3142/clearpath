"use client";

import { useEffect, useId, useRef, useState, type DragEvent } from "react";
import { CircleAlert, FileText, Info, RotateCw, Upload } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { apiBase } from "@/lib/api/client";
import { fetchExtraction, MAX_FILE_MB, MAX_PAGES, worthRetrying } from "@/lib/api/extract";
import { cx } from "@/lib/cx";
import { useDemo } from "@/lib/demo-store";
import { errorMessage } from "@/lib/live-status";

type State = { kind: "idle" } | { kind: "reading"; file: File } | { kind: "failed"; message: string; retry?: File };

/** After this long, say that it is still normal. */
const SLOW_S = 10;

/** Choose or drop the commercial invoice, and send it to POST /v1/extract. */
export function InvoiceUpload() {
  const { loadInvoice } = useDemo();
  const base = apiBase();
  const [state, setState] = useState<State>({ kind: "idle" });
  const [seconds, setSeconds] = useState(0);
  const [over, setOver] = useState(false);
  const request = useRef<AbortController | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const reading = state.kind === "reading";

  useEffect(() => () => request.current?.abort(), []);

  useEffect(() => {
    if (!reading) return;
    cancelRef.current?.focus();
    const timer = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [reading]);

  if (!base) {
    return (
      <p className="flex max-w-[64ch] items-start gap-2 rounded-card border border-rule bg-paper px-4 py-3 text-sm text-ink">
        <Info className="mt-0.5 size-4 shrink-0 text-ink-3" strokeWidth={1.5} aria-hidden="true" />
        <span>
          Reading your own invoice needs the ClearPath API, and this site is not connected to one. You can walk through
          the sample consignment instead.
        </span>
      </p>
    );
  }

  async function send(file: File) {
    if (!base) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setSeconds(0);
    setState({ kind: "reading", file });
    try {
      const read = await fetchExtraction(base, file, controller.signal);
      if (!controller.signal.aborted) loadInvoice(read, file.name);
    } catch (error) {
      if (controller.signal.aborted) return;
      setState({ kind: "failed", message: errorMessage(error), retry: worthRetrying(error) ? file : undefined });
    }
  }

  function choose(files: FileList | null) {
    if (!files || files.length === 0) return;
    if (files.length > 1) {
      setState({ kind: "failed", message: "Choose one file, the commercial invoice." });
      return;
    }
    void send(files[0]);
  }

  function cancel() {
    request.current?.abort();
    setState({ kind: "idle" });
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  const drop = {
    onDragOver: (e: DragEvent) => {
      e.preventDefault();
      setOver(true);
    },
    onDragLeave: (e: DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      setOver(false);
      choose(e.dataTransfer.files);
    },
  };

  return (
    <div className="flex flex-col gap-3">
      {state.kind === "reading" ? (
        <div className="flex min-h-[196px] flex-col justify-center gap-4 rounded-card border border-rule bg-card p-4 sm:p-6">
          <div className="flex items-start gap-3">
            <FileText className="mt-0.5 size-4 shrink-0 text-ink-3" strokeWidth={1.5} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-[15px] leading-snug font-medium break-words text-ink">{state.file.name}</p>
              <p className="mt-0.5 text-sm text-ink-2">
                Reading it with the ClearPath API, {seconds} s.
                {seconds >= SLOW_S ? " A scan or a photo can take up to two minutes." : ""}
              </p>
            </div>
            <Button ref={cancelRef} variant="secondary" onClick={cancel}>
              Cancel
            </Button>
          </div>
          <div className="h-1 overflow-hidden rounded-full bg-raised" aria-hidden="true">
            <div className="h-full w-1/3 animate-reading rounded-full bg-form motion-reduce:w-full motion-reduce:animate-none motion-reduce:opacity-40" />
          </div>
        </div>
      ) : (
        <div
          {...drop}
          className={cx(
            "flex min-h-[196px] flex-col items-center justify-center gap-3 rounded-card border border-dashed p-4 text-center transition-[border-color,background-color] duration-150 ease-form sm:p-6",
            over ? "border-form bg-form-tint/50" : "border-rule-strong bg-paper",
          )}
        >
          <FileText className="size-5 text-ink-3" strokeWidth={1.5} aria-hidden="true" />
          <div>
            <h2 className="text-[15px] font-medium text-ink">Commercial invoice</h2>
            <p className="mt-0.5 text-sm text-ink-2">
              <span className="hidden sm:inline">Drop the file here, or choose it. </span>
              PDF, PNG or JPEG, up to {MAX_FILE_MB} MB and {MAX_PAGES} pages.
            </p>
          </div>
          <label className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-control bg-form px-3.5 text-sm font-medium text-white transition-[background-color] duration-150 ease-form hover:bg-form-ink has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-form sm:h-9">
            <Upload className="size-4" strokeWidth={1.5} aria-hidden="true" />
            Choose the invoice
            <input
              ref={inputRef}
              type="file"
              accept="application/pdf,image/png,image/jpeg"
              className="sr-only"
              aria-describedby={hintId}
              onChange={(e) => {
                choose(e.currentTarget.files);
                e.currentTarget.value = "";
              }}
            />
          </label>
        </div>
      )}

      {/* Always present, so each failure is announced when it is put in. */}
      <div role="alert" className="empty:hidden">
        {state.kind === "failed" ? (
          <p className="flex flex-wrap items-start gap-x-2 gap-y-1 rounded-card border border-rule-strong bg-card px-4 py-3 text-sm text-ink">
            <CircleAlert className="mt-0.5 size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
            <span className="min-w-0 flex-1 basis-[24ch]">
              <span className="font-medium break-words">{state.message}</span>{" "}
              {state.retry ? "Nothing was loaded. Try again, or choose another file." : "Nothing was loaded."}
            </span>
            {state.retry ? (
              <button
                type="button"
                onClick={() => state.retry && void send(state.retry)}
                className="inline-flex items-center gap-1 font-medium underline decoration-rule-strong hover:decoration-ink [&_svg]:size-4"
              >
                <RotateCw strokeWidth={1.5} aria-hidden="true" />
                Try again
              </button>
            ) : null}
          </p>
        ) : null}
      </div>

      <p id={hintId} className="max-w-[72ch] text-xs text-ink-2">
        Choosing a file sends it to the ClearPath API. If that server uses an AI reader, it passes the pages on to the
        AI provider, Anthropic or OpenAI. The ClearPath API does not keep the file. What it reads stays in this browser
        tab.
      </p>
      <p className="sr-only" aria-live="polite">
        {reading ? "Reading the invoice." : ""}
      </p>
    </div>
  );
}
