"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, RotateCcw, Undo2 } from "lucide-react";
import { Wordmark } from "@/components/brand/Wordmark";
import { useDemo, type DemoState } from "@/lib/demo-store";
import { setBangla, useBangla } from "@/lib/bangla";
import { appMode } from "@/lib/app-mode";
import { STEPS } from "@/lib/steps";
import { cx } from "@/lib/cx";
import { DeleteDeclaration } from "./DeleteDeclaration";
import { BACK } from "@/components/motion/PageTransition";

/** How long "Undo reset" stays offered after Reset demo. */
const UNDO_MS = 8000;

const control =
  "inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-control px-2 text-sm font-medium whitespace-nowrap text-ink-2 transition-colors duration-150 ease-form hover:bg-raised hover:text-ink sm:h-9 sm:min-w-9 sm:px-2.5";

function DemoTag({ className }: { className?: string }) {
  return (
    <span className={cx("h-6 items-center rounded-cell bg-carbon-tint px-2 text-xs font-medium text-carbon-ink", className)}>
      Demo
    </span>
  );
}

/**
 * A labelled on/off switch in the header's control style. On phones the track gives way to a
 * filled chip (the header has no room for two tracks next to Delete); it is still a switch.
 */
function Toggle({ on, onChange, children }: { on: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={cx(
        control,
        "gap-2 border border-transparent",
        on && "max-sm:border-form/40 max-sm:bg-form-tint max-sm:text-form-ink",
      )}
    >
      <span
        aria-hidden="true"
        className={cx(
          "relative hidden h-[18px] w-[30px] shrink-0 rounded-full border transition-colors duration-150 ease-form sm:inline-block",
          on ? "border-form bg-form" : "border-rule-strong bg-card",
        )}
      >
        <span
          className={cx(
            "absolute top-[2px] left-0 size-3 rounded-full transition-transform duration-150 ease-form",
            on ? "translate-x-[14px] bg-white" : "translate-x-[2px] bg-ink-3",
          )}
        />
      </span>
      {children}
    </button>
  );
}

/** App shell header: wordmark, Declarations, Bangla labels, Explain terms; in the demo its tag, Restart and Exit; on an own invoice, Delete. */
export function AppHeader() {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const { done, hsPick, hsInfo, permitAction, permitGoods, explain, upload, declaration, setExplain, reset, restore, markDone } =
    useDemo();
  const bangla = useBangla();
  const path = pathname.replace(/\/$/, "");
  const onQueue = path === "/app";
  const mode = appMode(declaration, done);
  // A reset can be taken back for a few seconds: one stray click should not cost a judge the walk.
  const [undo, setUndo] = useState<{ state: DemoState; path: string } | null>(null);
  const undoTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(undoTimer.current), []);

  function onReset() {
    const snapshot = { state: { done, hsPick, hsInfo, permitAction, permitGoods, explain, upload }, path: pathname };
    reset();
    // Restart keeps the demo on and starts its walk again from the first step.
    markDone("upload");
    if (pathname.startsWith("/app/declaration")) router.push(STEPS[0].href);
    setUndo(snapshot);
    window.clearTimeout(undoTimer.current);
    undoTimer.current = window.setTimeout(() => setUndo(null), UNDO_MS);
    // Two copies exist (header row from sm, own row on phones): focus the one on screen.
    requestAnimationFrame(() =>
      [...document.querySelectorAll<HTMLElement>("[data-undo-reset]")].find((b) => b.offsetParent !== null)?.focus(),
    );
  }

  function onExit() {
    window.clearTimeout(undoTimer.current);
    setUndo(null);
    reset();
    router.push("/app/");
  }

  function onUndo() {
    if (!undo) return;
    window.clearTimeout(undoTimer.current);
    restore(undo.state);
    if (undo.path !== pathname) router.push(undo.path);
    setUndo(null);
  }

  // One set of demo controls: in the header row from sm, in a row of their own on phones.
  const demoControls = (
    <>
      {undo ? (
        <button type="button" data-undo-reset="" onClick={onUndo} className={cx(control, "text-ink")}>
          <Undo2 className="size-4" strokeWidth={1.5} aria-hidden="true" />
          Undo restart
        </button>
      ) : (
        <button type="button" onClick={onReset} className={control}>
          <RotateCcw className="size-4" strokeWidth={1.5} aria-hidden="true" />
          Restart
        </button>
      )}
      <button type="button" onClick={onExit} className={control}>
        <LogOut className="size-4" strokeWidth={1.5} aria-hidden="true" />
        Exit demo
      </button>
    </>
  );

  return (
    <header
      data-app-header=""
      style={{ viewTransitionName: "app-header" }}
      className="sticky top-0 z-30 border-b border-rule bg-paper/95 backdrop-blur-sm"
    >
      <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-2 px-4 sm:gap-6 sm:px-6">
        <Wordmark compact />
        <nav aria-label="App">
          <Link
            href="/app/"
            transitionTypes={onQueue ? undefined : BACK}
            aria-current={onQueue ? "page" : undefined}
            className={cx(
              "inline-flex h-11 items-center rounded-control px-2 text-sm font-medium whitespace-nowrap transition-colors duration-150 ease-form sm:h-9 sm:px-3",
              onQueue ? "bg-raised text-ink" : "text-ink-2 hover:bg-raised hover:text-ink",
            )}
          >
            Declarations
            <span lang="bn" className="bn ml-2 hidden text-xs font-normal text-ink-2 md:inline">
              ঘোষণা
            </span>
          </Link>
        </nav>

        <div className="ml-auto flex items-center sm:gap-2">
          {mode === "demo" ? <DemoTag className="mr-2 hidden sm:inline-flex" /> : null}
          {/* The language's own name, as language switches are labelled; not a .bn label, so it never hides. */}
          <Toggle on={bangla} onChange={setBangla}>
            <span lang="bn" aria-hidden="true">
              বাংলা
            </span>
            <span className="sr-only">Bangla labels</span>
          </Toggle>
          <Toggle on={explain} onChange={setExplain}>
            <span aria-hidden="true" className="sm:hidden">
              Explain
            </span>
            <span className="sr-only sm:not-sr-only">Explain terms</span>
          </Toggle>
          {mode === "own" ? (
            <DeleteDeclaration className={control} iconOnlyOnPhones />
          ) : mode === "demo" ? (
            <div className="hidden items-center gap-2 sm:flex">{demoControls}</div>
          ) : null}
          <p className="sr-only" aria-live="polite">
            {undo && mode === "demo" ? "Demo restarted. Undo is available for a few seconds." : ""}
          </p>
        </div>
      </div>
      {mode === "demo" ? (
        <div className="flex h-11 items-center gap-1 border-t border-rule px-4 sm:hidden">
          <DemoTag className="mr-auto inline-flex" />
          {demoControls}
        </div>
      ) : null}
    </header>
  );
}
