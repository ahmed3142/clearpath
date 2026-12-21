"use client";

import { useEffect, useId, useRef, useState, type DragEvent } from "react";
import { CircleAlert, FileText, Info, RotateCw, Upload } from "lucide-react";
import { Explain } from "@/components/app/Explain";
import { Button } from "@/components/ui/Button";
import { apiBase } from "@/lib/api/client";
import { fetchExtraction, MAX_FILE_MB, MAX_PAGES, worthRetrying } from "@/lib/api/extract";
import { cx } from "@/lib/cx";
import { useDemo } from "@/lib/demo-store";
import { errorMessage } from "@/lib/live-status";

type State = { kind: "idle" } | { kind: "reading"; file: File } | { kind: "failed"; message: string; retry?: File };

/** The drop zone, and the panels that take its place. */
const ZONE =
  "flex min-h-[280px] flex-col items-center justify-center gap-4 rounded-card border border-dashed p-6 text-center transition-[border-color,background-color] duration-150 ease-form sm:min-h-[320px]";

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
      <div className={cx(ZONE, "border-solid border-rule bg-paper")}>
        <span className="flex size-12 items-center justify-center rounded-full bg-raised">
          <Info className="size-5 text-ink-2" strokeWidth={1.5} aria-hidden="true" />
        </span>
        <div>
          <p className="text-lg font-medium text-ink">Upload is unavailable</p>
          <p className="mt-1 text-sm text-ink-2">No ClearPath API is connected to this site</p>
        </div>
      </div>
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
        <div className={cx(ZONE, "border-rule-strong bg-paper")}>
          <span className="flex size-12 items-center justify-center rounded-full bg-card">
            <FileText className="size-5 text-form" strokeWidth={1.5} aria-hidden="true" />
          </span>
          <div className="w-full max-w-sm">
            <p className="text-base font-medium break-words text-ink">{state.file.name}</p>
            <p className="mt-1 text-sm text-ink-2 tabular-nums">
              Reading · {seconds} s{seconds >= SLOW_S ? " · scans take up to 2 min" : ""}
            </p>
            <div className="mt-4 h-1 overflow-hidden rounded-full bg-raised" aria-hidden="true">
              <div className="h-full w-1/3 animate-reading rounded-full bg-form motion-reduce:w-full motion-reduce:animate-none motion-reduce:opacity-40" />
            </div>
          </div>
          <Button ref={cancelRef} variant="secondary" onClick={cancel}>
            Cancel
          </Button>
        </div>
      ) : (
        <div {...drop} className={cx(ZONE, over ? "border-form bg-form-tint/50" : "border-rule-strong bg-paper")}>
          <span className="flex size-12 items-center justify-center rounded-full bg-card">
            <Upload className="size-5 text-form" strokeWidth={1.5} aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-lg font-medium text-ink">
              <span className="hidden sm:inline">Drop the commercial invoice here</span>
              <span className="sm:hidden">Upload the commercial invoice</span>
            </h2>
            <p className="mt-1 text-sm text-ink-2">
              PDF, PNG or JPEG · up to {MAX_FILE_MB} MB, {MAX_PAGES} pages
            </p>
          </div>
          <label className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-control bg-ink px-4 text-sm font-medium text-white transition-[background-color] duration-150 ease-form hover:bg-ink/85 has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-form">
            Choose file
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
          <p className="flex flex-wrap items-start gap-x-2 gap-y-1 rounded-control border border-rule-strong bg-card px-4 py-3 text-sm text-ink">
            <CircleAlert className="mt-0.5 size-4 shrink-0 text-carbon-ink" strokeWidth={1.5} aria-hidden="true" />
            <span className="min-w-0 flex-1 basis-[24ch]">
              <span className="font-medium break-words">{state.message}</span>{" "}
              <span className="text-ink-2">Nothing was loaded</span>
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

      <p id={hintId} className="text-xs text-ink-2">
        Sent to the ClearPath API and its AI reader (Anthropic or OpenAI), not kept
        <Explain>. What it reads stays in this browser tab</Explain>
      </p>
      <p className="sr-only" aria-live="polite">
        {reading ? "Reading the invoice." : ""}
      </p>
    </div>
  );
}
