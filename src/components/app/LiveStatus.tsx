"use client";

import { useRef } from "react";
import { RotateCw } from "lucide-react";
import { useDemo } from "@/lib/demo-store";
import { useLiveDeclaration } from "@/lib/live-declaration";
import type { LiveStatus as Status } from "@/lib/live-status";

/** Where the Bill of Entry, its checks and the permits come from. */
export function LiveStatus() {
  return (
    <StatusLine
      live={useLiveDeclaration()}
      working="Working it out…"
      done="Live from the ClearPath API"
    />
  );
}

/**
 * One line saying where a step's results come from: the ClearPath API, or the sample. After a
 * failure an uploaded invoice has no results, so the line says that instead.
 * Only a failure is announced; each step announces what the agent's own actions changed.
 */
export function StatusLine({
  live,
  working,
  done,
}: {
  live: { status: Status; error?: string; retry(): void };
  working: string;
  done: string;
}) {
  const line = useRef<HTMLParagraphElement>(null);
  const { declaration } = useDemo();
  // Say nothing once it worked: only while working, or after a failure.
  if (live.status === "sample" || live.status === "incomplete" || live.status === "live") return null;
  const failed = live.status === "error";

  function tryAgain() {
    // The button goes as soon as the retry starts. Focus this line, which stays, instead.
    line.current?.focus();
    live.retry();
  }

  return (
    <p ref={line} tabIndex={-1} className="text-sm text-ink-2 outline-none">
      {/* Always present, so the error is announced each time it is put in. */}
      <span role="alert">
        {failed ? (
          <>
            <span className="font-medium text-ink">{live.error}</span>{" "}
            {declaration.kind === "sample" ? "Showing sample results." : "Your work is kept."}
          </>
        ) : null}
      </span>
      {failed ? (
        <button
          type="button"
          onClick={tryAgain}
          className="ml-3 inline-flex items-center gap-1 align-bottom font-medium text-ink underline decoration-rule-strong hover:decoration-ink [&_svg]:size-4"
        >
          <RotateCw strokeWidth={1.5} aria-hidden="true" />
          Try again
        </button>
      ) : live.status === "loading" ? (
        working
      ) : (
        done
      )}
    </p>
  );
}
