"use client";

import { useEffect, useRef, ViewTransition } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check } from "lucide-react";
import { STEPS } from "@/lib/steps";
import { doneSteps } from "@/lib/current-declaration";
import { allHsConfirmed } from "@/lib/declaration";
import { useDemo } from "@/lib/demo-store";
import { appMode } from "@/lib/app-mode";
import { cx } from "@/lib/cx";
import { BACK, FORWARD } from "@/components/motion/PageTransition";

function norm(p: string) {
  return p.replace(/\/+$/, "");
}

/** The six steps, in one row above the step panel. It scrolls sideways on phones. */
export function StepNav() {
  const pathname = norm(usePathname() ?? "");
  const { done: walked, hsPick, declaration, markDone } = useDemo();
  const done = doneSteps(declaration, walked);
  const listRef = useRef<HTMLOListElement>(null);
  const firstPath = useRef(pathname);
  const idx = STEPS.findIndex((s) => norm(s.href) === pathname);
  const allConfirmed = allHsConfirmed(hsPick, declaration.classifications);
  // Without its missing details an uploaded invoice has no duty, so walking past is not enough.
  const incomplete = declaration.kind === "upload" && declaration.problems.length > 0;
  // Nothing started: the later steps wait for an invoice. Opening one must not start the demo.
  const empty = appMode(declaration, walked) === "empty";

  // Jumping ahead (step nav, deep link) counts the steps before this one as walked, so the
  // draft's boxes fill as they would have. BSW permits marks itself once nothing blocks
  // (PermitsStep), so it is never faked here; Classify has its own rule below.
  useEffect(() => {
    if (idx <= 0 || incomplete || empty) return;
    for (const s of STEPS.slice(0, idx)) {
      if (s.slug !== "permits" && s.slug !== "classify") markDone(s.slug);
    }
  }, [idx, incomplete, empty, markDone]);

  // Classify counts as walked only once every code is confirmed. This also runs when the stored
  // picks arrive after a full page load, which first renders the server's empty picks. Reset
  // demo clears the picks, so then it marks nothing and the draft stays empty.
  useEffect(() => {
    if (!empty && allConfirmed && idx > STEPS.findIndex((s) => s.slug === "classify")) markDone("classify");
  }, [empty, allConfirmed, idx, markDone]);

  // After a client-side step change, focus the new step's heading so keyboard and screen
  // reader users start at the top of the step, not on <body>. Not on the first load, and not
  // after Reset demo, which hands focus to its Undo button (AppHeader) for the few seconds it lasts.
  useEffect(() => {
    if (pathname === firstPath.current) return;
    firstPath.current = "";
    if (document.activeElement?.hasAttribute("data-undo-reset")) return;
    const h1 = document.querySelector<HTMLElement>("main h1");
    if (!h1) return;
    if (!h1.hasAttribute("tabindex")) h1.setAttribute("tabindex", "-1");
    h1.focus({ preventScroll: true });
  }, [pathname]);

  // On the horizontal strip (phones), keep the current step in view. It also reruns once the
  // stored declaration arrives (`empty` flips): a reload first renders the steps without a
  // current link, so measuring on the path change alone found nothing to scroll to.
  useEffect(() => {
    const list = listRef.current;
    const current = list?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!list || !current || list.scrollWidth <= list.clientWidth) return;
    const l = list.getBoundingClientRect();
    const c = current.getBoundingClientRect();
    list.scrollLeft += c.left - l.left - (l.width - c.width) / 2;
  }, [pathname, empty]);

  return (
    <nav aria-label="Declaration steps">
      <ol
        ref={listRef}
        className="-mx-4 flex overflow-x-auto border-b border-rule px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:overflow-visible lg:px-0"
      >
        {STEPS.map((step, i) => {
          const current = pathname === norm(step.href);
          const isDone = done[step.slug];
          if (empty && i > 0) {
            return (
              <li key={step.slug} className="shrink-0 lg:flex-1">
                <span
                  aria-disabled="true"
                  className="-mb-px flex h-12 cursor-not-allowed items-center gap-2.5 border-b-2 border-transparent pr-4 text-sm text-ink-3 lg:pr-2"
                >
                  <span
                    className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-raised text-xs leading-none text-ink-3 tabular-nums"
                    aria-hidden="true"
                  >
                    {i + 1}
                  </span>
                  <span className="whitespace-nowrap">{step.label}</span>
                  <span lang="bn" className="bn hidden text-xs whitespace-nowrap xl:inline">
                    {step.labelBn}
                  </span>
                </span>
              </li>
            );
          }
          return (
            <li key={step.slug} className="shrink-0 lg:flex-1">
              <Link
                href={step.href}
                transitionTypes={current ? undefined : i > idx ? FORWARD : BACK}
                aria-current={current ? "step" : undefined}
                className={cx(
                  "relative -mb-px flex h-12 items-center gap-2.5 border-b-2 pr-4 text-sm transition-colors duration-150 ease-form lg:pr-2",
                  current
                    ? "border-transparent font-medium text-ink"
                    : isDone
                      ? "border-form/60 text-ink-2 hover:border-form hover:text-ink"
                      : "border-transparent text-ink-2 hover:border-rule-strong hover:text-ink",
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
                <span lang="bn" className="bn hidden text-xs font-normal whitespace-nowrap text-ink-3 xl:inline">
                  {step.labelBn}
                </span>
                {isDone ? <span className="sr-only">(done)</span> : null}
                {current ? (
                  // One underline that glides from the step you left to the one you opened.
                  <ViewTransition name="step-current" share="step-glide" default="none">
                    <span aria-hidden="true" className="absolute inset-x-0 -bottom-0.5 h-0.5 bg-ink" />
                  </ViewTransition>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
