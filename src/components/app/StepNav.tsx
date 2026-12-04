"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check } from "lucide-react";
import { STEPS } from "@/lib/steps";
import { useDemo } from "@/lib/demo-store";
import { cx } from "@/lib/cx";

function norm(p: string) {
  return p.replace(/\/+$/, "");
}

/** The six steps. Horizontal strip on top below xl, a vertical list on the left from xl. */
export function StepNav() {
  const pathname = norm(usePathname() ?? "");
  const { done } = useDemo();
  const listRef = useRef<HTMLOListElement>(null);

  // On the horizontal strip, keep the current step in view.
  useEffect(() => {
    const list = listRef.current;
    const current = list?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!list || !current || list.scrollWidth <= list.clientWidth) return;
    list.scrollLeft = current.offsetLeft - list.clientWidth / 2 + current.clientWidth / 2;
  }, [pathname]);

  return (
    <nav aria-label="Declaration steps">
      <ol ref={listRef} className="relative -mx-4 flex gap-1 overflow-x-auto px-4 py-1 sm:-mx-6 sm:px-6 xl:mx-0 xl:flex-col xl:overflow-visible xl:px-0 xl:py-0">
        {STEPS.map((step, i) => {
          const current = pathname === norm(step.href);
          const isDone = done[step.slug];
          return (
            <li key={step.slug} className="shrink-0">
              <Link
                href={step.href}
                aria-current={current ? "step" : undefined}
                className={cx(
                  "flex h-9 items-center gap-2.5 rounded-control border px-2.5 text-sm transition-colors duration-150 ease-form",
                  current
                    ? "border-rule-strong bg-card font-medium text-ink"
                    : "border-transparent text-ink-2 hover:bg-raised hover:text-ink",
                )}
              >
                {/* Round step marker, so it never reads as a square SAD BoxTag. */}
                <span
                  className={cx(
                    "inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs leading-none tabular-nums",
                    isDone ? "bg-form text-white" : current ? "bg-ink text-white" : "bg-raised text-ink-2",
                  )}
                  aria-hidden="true"
                >
                  {isDone ? <Check className="size-4" strokeWidth={1.5} /> : i + 1}
                </span>
                <span className="whitespace-nowrap">{step.label}</span>
                <span lang="bn" className="ml-auto hidden pl-2 text-xs text-ink-2 xl:inline">
                  {step.labelBn}
                </span>
                {isDone ? <span className="sr-only">(done)</span> : null}
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
