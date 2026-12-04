"use client";

import { useEffect, useRef } from "react";
import { FileText, X } from "lucide-react";
import { useDemo } from "@/lib/demo-store";
import { DeclarationRail, RAIL_BOXES } from "./DeclarationRail";

/** Below lg the rail lives in a bottom sheet, opened from a bar pinned to the viewport bottom. */
export function RailDrawer() {
  const ref = useRef<HTMLDialogElement>(null);
  const { done } = useDemo();
  const filled = RAIL_BOXES.filter((b) => done[b.filledBy]).length;

  // The sheet sits in an lg:hidden wrapper. If the viewport grows past lg while it is
  // open (a tablet rotated to landscape), close it so the page does not stay inert.
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 64rem)");
    const onChange = (e: MediaQueryListEvent) => {
      if (e.matches) ref.current?.close();
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return (
    <div className="lg:hidden">
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-rule bg-paper/95 px-4 py-2.5 backdrop-blur-sm sm:px-6">
        <button
          type="button"
          onClick={() => ref.current?.showModal()}
          className="flex h-11 w-full items-center gap-2.5 rounded-control border border-rule-strong bg-card px-3.5 text-sm font-medium text-ink"
          aria-haspopup="dialog"
        >
          <FileText className="size-[18px] text-ink-2" strokeWidth={1.5} aria-hidden="true" />
          Bill of Entry draft
          <span className="ml-auto text-xs font-normal text-ink-2">
            {filled} of {RAIL_BOXES.length} boxes filled
          </span>
        </button>
      </div>

      <dialog
        ref={ref}
        aria-label="Bill of Entry draft"
        className="m-0 mt-auto max-h-[85dvh] w-full max-w-none overflow-y-auto rounded-t-panel border border-rule bg-paper p-0 text-ink backdrop:bg-ink/40"
        onClick={(e) => {
          if (e.target === e.currentTarget) ref.current?.close();
        }}
      >
        <div className="sticky top-0 z-10 flex justify-end bg-paper/95 px-3 pt-3 backdrop-blur-sm">
          <button
            type="button"
            onClick={() => ref.current?.close()}
            className="inline-flex size-11 items-center justify-center rounded-control text-ink-2 transition-colors duration-150 ease-form hover:bg-raised hover:text-ink md:size-9"
            aria-label="Close the draft"
          >
            <X className="size-[18px]" strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
        <DeclarationRail className="px-4 pb-6" placement="drawer" />
      </dialog>
    </div>
  );
}
