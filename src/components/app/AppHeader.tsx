"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { RotateCcw, Undo2 } from "lucide-react";
import { Wordmark } from "@/components/brand/Wordmark";
import { SampleNote } from "@/components/ui/SampleNote";
import { useDemo, type DemoState } from "@/lib/demo-store";
import { useLiveDeclaration } from "@/lib/live-declaration";
import { STEPS } from "@/lib/steps";
import { cx } from "@/lib/cx";
import { DeleteDeclaration } from "./DeleteDeclaration";

/** How long "Undo reset" stays offered after Reset demo. */
const UNDO_MS = 8000;

const control =
  "inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-control px-2 text-sm font-medium whitespace-nowrap text-ink-2 transition-colors duration-150 ease-form hover:bg-raised hover:text-ink sm:h-9 sm:min-w-9 sm:px-2.5";

/**
 * What the sample marker says, if anything. It names sample results only where they are on
 * screen: with the API, the later steps show its results for the sample consignment.
 */
function sampleNote(path: string, live: boolean): string {
  const worksOut = ["/classify", "/duty", "/permits", "/bill-of-entry"].some((s) => path.endsWith(s));
  if (!live) return "Round 1 prototype · sample data";
  return worksOut ? "Sample consignment" : "Sample data";
}

/** App shell header: wordmark, Declarations nav, Explain terms, reset or delete, sample marker. */
export function AppHeader() {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const { done, hsPick, hsInfo, permitAction, permitGoods, explain, upload, setExplain, reset, restore } = useDemo();
  const { status } = useLiveDeclaration();
  const path = pathname.replace(/\/$/, "");
  const onQueue = path === "/app";
  // Nothing of the sample is on the steps until its documents are chosen.
  const note =
    upload || (!onQueue && !done.upload) ? undefined : sampleNote(path, status === "live" || status === "loading");
  // A reset can be taken back for a few seconds: one stray click should not cost a judge the walk.
  const [undo, setUndo] = useState<{ state: DemoState; path: string } | null>(null);
  const undoTimer = useRef<number | undefined>(undefined);
  const undoRef = useRef<HTMLButtonElement>(null);

  useEffect(() => () => window.clearTimeout(undoTimer.current), []);

  function onReset() {
    const snapshot = { state: { done, hsPick, hsInfo, permitAction, permitGoods, explain, upload }, path: pathname };
    reset();
    // Reset starts the walk again from the first step.
    if (pathname.startsWith("/app/declaration")) router.push(STEPS[0].href);
    setUndo(snapshot);
    window.clearTimeout(undoTimer.current);
    undoTimer.current = window.setTimeout(() => setUndo(null), UNDO_MS);
    requestAnimationFrame(() => undoRef.current?.focus());
  }

  function onUndo() {
    if (!undo) return;
    window.clearTimeout(undoTimer.current);
    restore(undo.state);
    if (undo.path !== pathname) router.push(undo.path);
    setUndo(null);
  }

  return (
    <header data-app-header="" className="sticky top-0 z-30 border-b border-rule bg-paper/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-2 px-4 sm:gap-6 sm:px-6">
        <Wordmark />
        <nav aria-label="App">
          <Link
            href="/app/"
            aria-current={onQueue ? "page" : undefined}
            className={cx(
              "inline-flex h-11 items-center rounded-control px-2 text-sm font-medium whitespace-nowrap transition-colors duration-150 ease-form sm:h-9 sm:px-3",
              onQueue ? "bg-raised text-ink" : "text-ink-2 hover:bg-raised hover:text-ink",
            )}
          >
            Declarations
            <span lang="bn" className="ml-2 hidden text-xs font-normal text-ink-2 md:inline">
              ঘোষণা
            </span>
          </Link>
        </nav>

        <div className="ml-auto flex items-center sm:gap-2">
          {note ? <SampleNote text={note} className="mr-2 hidden lg:block" /> : null}
          <button
            type="button"
            role="switch"
            aria-checked={explain}
            onClick={() => setExplain(!explain)}
            className={cx(control, "gap-2")}
          >
            <span
              aria-hidden="true"
              className={cx(
                "relative inline-block h-[18px] w-[30px] rounded-full border transition-colors duration-150 ease-form",
                explain ? "border-form bg-form" : "border-rule-strong bg-card",
              )}
            >
              <span
                className={cx(
                  "absolute top-[2px] left-0 size-3 rounded-full transition-transform duration-150 ease-form",
                  explain ? "translate-x-[14px] bg-white" : "translate-x-[2px] bg-ink-3",
                )}
              />
            </span>
            <span aria-hidden="true" className="sm:hidden">
              Explain
            </span>
            <span className="sr-only sm:not-sr-only">Explain terms</span>
          </button>
          {upload ? (
            <DeleteDeclaration className={control} iconOnlyOnPhones />
          ) : undo ? (
            <button ref={undoRef} type="button" data-undo-reset="" onClick={onUndo} className={cx(control, "text-ink")}>
              <Undo2 className="size-4" strokeWidth={1.5} aria-hidden="true" />
              <span className="hidden sm:inline">Undo reset</span>
              <span className="sr-only sm:hidden">Undo reset</span>
            </button>
          ) : (
            <button type="button" onClick={onReset} className={control}>
              <RotateCcw className="size-4" strokeWidth={1.5} aria-hidden="true" />
              <span className="hidden sm:inline">Reset demo</span>
              <span className="sr-only sm:hidden">Reset demo</span>
            </button>
          )}
          <p className="sr-only" aria-live="polite">
            {undo && !upload ? "Demo reset. Undo is available for a few seconds." : ""}
          </p>
        </div>
      </div>
      {note ? <SampleNote text={note} className="border-t border-rule px-4 py-1.5 sm:px-6 lg:hidden" /> : null}
    </header>
  );
}
