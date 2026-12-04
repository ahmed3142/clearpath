"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { RotateCcw } from "lucide-react";
import { Wordmark } from "@/components/brand/Wordmark";
import { SampleNote } from "@/components/ui/SampleNote";
import { useDemo } from "@/lib/demo-store";
import { cx } from "@/lib/cx";

/** App shell header: wordmark, Declarations nav, Explain terms, Reset demo, sample-data marker. */
export function AppHeader() {
  const pathname = usePathname() ?? "";
  const { explain, setExplain, reset } = useDemo();
  const onQueue = pathname.replace(/\/$/, "") === "/app";

  return (
    <header className="sticky top-0 z-30 border-b border-rule bg-paper/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-2 px-4 sm:gap-6 sm:px-6">
        <Wordmark />
        <nav aria-label="App">
          <Link
            href="/app/"
            aria-current={onQueue ? "page" : undefined}
            className={cx(
              "inline-flex h-9 items-center rounded-control px-2 text-sm font-medium whitespace-nowrap transition-colors sm:px-3 duration-150 ease-form",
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
          <SampleNote className="mr-2 hidden lg:block" />
          <button
            type="button"
            role="switch"
            aria-checked={explain}
            onClick={() => setExplain(!explain)}
            className="inline-flex h-9 items-center gap-2 rounded-control px-2 text-sm font-medium whitespace-nowrap text-ink-2 sm:px-2.5 transition-colors duration-150 ease-form hover:bg-raised hover:text-ink"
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
                  "absolute top-[2px] size-3 rounded-full transition-transform duration-150 ease-form",
                  explain ? "translate-x-[14px] bg-white" : "translate-x-[2px] bg-ink-3",
                )}
              />
            </span>
            <span aria-hidden="true" className="sm:hidden">
              Explain
            </span>
            <span className="sr-only sm:not-sr-only">Explain terms</span>
          </button>
          <button
            type="button"
            onClick={reset}
            className="inline-flex h-9 min-w-9 items-center justify-center gap-1.5 rounded-control px-2 text-sm font-medium whitespace-nowrap text-ink-2 sm:px-2.5 transition-colors duration-150 ease-form hover:bg-raised hover:text-ink"
          >
            <RotateCcw className="size-4" strokeWidth={1.5} aria-hidden="true" />
            <span className="hidden sm:inline">Reset demo</span>
            <span className="sr-only sm:hidden">Reset demo</span>
          </button>
        </div>
      </div>
      <SampleNote className="border-t border-rule px-4 py-1.5 sm:px-6 lg:hidden" />
    </header>
  );
}
