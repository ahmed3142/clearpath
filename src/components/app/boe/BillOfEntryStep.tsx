"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowLeft, Check, CircleCheck, Copy, Printer } from "lucide-react";
import { Stamp } from "@/components/sad/Stamp";
import { Button } from "@/components/ui/Button";
import { cx } from "@/lib/cx";
import { useDemo } from "@/lib/demo-store";
import { DraftPending, useDraftPending } from "@/components/app/DraftPending";
import { Explain } from "@/components/app/Explain";
import { LiveStatus } from "@/components/app/LiveStatus";
import { ExplainNote, StepTitle } from "@/components/app/queue/text";
import { goodsOf } from "@/components/app/permits/permit-view";
import { blockingPermits, permitName } from "@/lib/declaration";
import { useLiveBoe, useLiveDeclaration } from "@/lib/live-declaration";
import { permitsOf } from "@/lib/current-declaration";
import { consignment } from "@/lib/sample-data";
import { stepBySlug } from "@/lib/steps";
import { bdt } from "@/lib/format";
import { asycudaText, checkViews, declarationTotal, draftOf, itemViews, sadAmount } from "./boe-model";
import { SadSheet } from "./SadSheet";
import { CHECKS_ANCHOR, CheckLine, checkTally, ValidationList } from "./ValidationList";
import { BACK } from "@/components/motion/PageTransition";

type CopyState = "idle" | "copied" | "failed";

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Clipboard API unavailable (insecure context, permissions): fall back to a hidden textarea.
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

/** Step 6: the SAD-format draft, the checks run on it, and the way out to ASYCUDA World. */
export function BillOfEntryStep() {
  return useDraftPending() ? <DraftPending slug="bill-of-entry" /> : <BillOfEntry />;
}

function BillOfEntry() {
  const { declaration, hsPick, hsInfo, permitAction, explain, done, markDone } = useDemo();
  const checksTitleId = useId();
  const [copy, setCopy] = useState<CopyState>("idle");
  const resetTimer = useRef<number | undefined>(undefined);

  const boe = useLiveBoe();
  // While the API works out a new answer, the one on screen may be for earlier choices:
  // nothing is ready, copied or printed from it.
  const working = useLiveDeclaration().status === "loading";
  const items = itemViews(declaration, hsPick, boe, hsInfo);
  const draft = draftOf(declaration, boe);
  const office =
    declaration.kind === "upload"
      ? `customs office ${declaration.upload.details.officeCode.trim()}`
      : `${consignment.customsOffice.name} (office ${consignment.customsOffice.code})`;
  const totalTax = declarationTotal(items);
  const checks = checkViews(declaration, hsPick, permitAction, boe, hsInfo);
  const blockers = checks.filter((c) => c.blocking);
  const ready = blockers.length === 0 && !working;
  const missingPermits = blockingPermits(permitAction, permitsOf(declaration, boe));
  const permitBlock = missingPermits[0];
  // The permit banner below stands for the check that reports it; every other blocker gets its own row.
  const otherBlockers = blockers.filter((b) => !(permitBlock && (b.id === "permits" || b.id === "btrc-noc-missing")));
  // One check reports every missing permit; each is its own thing to fix.
  const toFix = otherBlockers.length + Math.max(missingPermits.length, blockers.length - otherBlockers.length);
  // Non-blocking checks that still deserve a look; listed above the form so they are not five screens down.
  const notes = checks.filter((c) => !c.blocking && c.kind !== "pass");
  const step = stepBySlug("bill-of-entry");
  const prev = stepBySlug("permits");

  // The last step counts as done once the draft is ready to file.
  useEffect(() => {
    if (ready && !done["bill-of-entry"]) markDone("bill-of-entry");
  }, [ready, done, markDone]);

  useEffect(() => () => window.clearTimeout(resetTimer.current), []);

  async function onCopy() {
    // Clear the status first so a repeat click changes the live region and is announced again.
    window.clearTimeout(resetTimer.current);
    setCopy("idle");
    const ok = await copyText(asycudaText(declaration, hsPick, boe, hsInfo));
    window.requestAnimationFrame(() => setCopy(ok ? "copied" : "failed"));
    resetTimer.current = window.setTimeout(() => setCopy("idle"), 4000);
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 print:hidden">
        <StepTitle label={step.label} labelBn={step.labelBn}>
          <p>
            {consignment.declaration.type} at {office} · {items.length} {items.length === 1 ? "item" : "items"}
          </p>
        </StepTitle>
        <LiveStatus />
        <div className="flex flex-wrap items-center gap-3">
          <Button variant={ready ? "primary" : "secondary"} onClick={onCopy} disabled={working}>
            <Copy aria-hidden="true" />
            Copy box values
          </Button>
          <Button variant="secondary" onClick={() => window.print()} disabled={working}>
            <Printer aria-hidden="true" />
            Print draft
          </Button>
          <p
            role="status"
            aria-live="polite"
            className={cx(
              "inline-flex items-center gap-1 text-sm transition-opacity duration-150 ease-form",
              copy === "idle" ? "opacity-0" : "opacity-100",
              copy === "failed" ? "text-ink" : "text-ink-2",
            )}
          >
            {copy === "copied" ? (
              <>
                <Check className="size-4" strokeWidth={1.5} aria-hidden="true" />
                Copied, box by box
              </>
            ) : copy === "failed" ? (
              "Copy failed: clipboard blocked"
            ) : null}
          </p>
        </div>
        <Explain>
          <ExplainNote title="The draft">
            <p>
              Every value carries its SAD box number, ready to key into ASYCUDA World. Copy box values puts them on the
              clipboard as plain text, box by box. ClearPath prepares the draft; you key it in and file it.
            </p>
          </ExplainNote>
        </Explain>
      </div>

      {/* Verdict: ready, or what blocks filing and where to fix it; then every other non-pass check, one line each */}
      <section aria-label="Filing status" className="print:hidden">
        <div className="flex flex-col overflow-hidden rounded-card border border-rule bg-card">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-4 sm:px-5">
            {ready ? (
              <p className="flex flex-wrap items-center gap-x-2 text-xl display-soft text-form-ink">
                <CircleCheck className="size-4 shrink-0 text-form" strokeWidth={1.5} aria-hidden="true" />
                Ready to file
                {notes.length > 0 ? (
                  <span className="text-base text-ink-2">
                    · {notes.length} {notes.length === 1 ? "warning" : "warnings"} to review
                  </span>
                ) : null}
              </p>
            ) : (
              <p className="flex flex-wrap items-baseline gap-x-2 text-xl display-soft text-ink">
                Not ready to file <span className="text-base text-ink-2 tabular-nums">· {toFix} to fix</span>
              </p>
            )}
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              <span className="text-ink-2 tabular-nums">{checkTally(checks)}</span>
              <a
                href={`#${CHECKS_ANCHOR}`}
                className="inline-flex items-center gap-1 font-medium text-ink underline decoration-rule-strong underline-offset-2 hover:decoration-ink [&_svg]:size-4"
              >
                All {checks.length} checks
                <ArrowDown strokeWidth={1.5} aria-hidden="true" />
              </a>
            </p>
          </div>
          {ready ? (
            <Explain>
              <p className="border-t border-rule px-4 py-3 text-sm text-ink-2 sm:px-5">
                No check fails and every HS code is confirmed. Key the boxes into ASYCUDA World, or print the draft for
                the file.
              </p>
            </Explain>
          ) : (
            <>
              {permitBlock ? (
                <div className="flex flex-col gap-3 border-t border-rule bg-stamp-tint px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
                    <Stamp tone="stamp" text="Missing" className="self-start sm:self-center" />
                    <p className="text-sm text-ink">
                      <span className="font-medium">
                        {permitName(permitBlock)} for {goodsOf(declaration, permitBlock)}
                      </span>
                      {missingPermits.length > 1 ? (
                        <span className="text-ink-2"> · {missingPermits.length - 1} more missing</span>
                      ) : null}
                      <Explain>
                        <span className="block text-ink-2">
                          {permitBlock.id === "ccie-irc" || permitBlock.id === "btrc-enlistment"
                            ? "It must be on file before filing, or the Bill of Entry will stall at customs."
                            : "Apply on BSW before filing, or the Bill of Entry will stall at customs."}
                        </span>
                      </Explain>
                    </p>
                  </div>
                  <Button href={`${prev.href}`} transitionTypes={BACK} variant="primary" className="self-start sm:self-center">
                    <ArrowLeft aria-hidden="true" />
                    {prev.label}
                  </Button>
                </div>
              ) : null}
              {otherBlockers.map((b) => (
                <div
                  key={b.id}
                  className="flex flex-col gap-3 border-t border-rule px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
                    <span className="self-start rounded-cell bg-carbon-tint px-1.5 py-0.5 text-xs font-medium whitespace-nowrap text-carbon-ink sm:self-center">
                      {b.kind === "confirm" ? "Needs your confirmation" : "Fails"}
                    </span>
                    <p className="text-sm font-medium text-ink">{b.title}</p>
                  </div>
                  {b.fix ? (
                    <Button href={b.fix.href} transitionTypes={BACK} variant="secondary" className="self-start sm:self-center">
                      {b.fix.label}
                    </Button>
                  ) : null}
                </div>
              ))}
            </>
          )}
          {notes.length > 0 ? (
            <ul aria-label="Also worth a look" className="divide-y divide-rule border-t border-rule">
              {notes.map((c) => (
                <CheckLine key={c.id} c={c} />
              ))}
            </ul>
          ) : null}
        </div>
      </section>

      <section aria-labelledby="boe-form-title" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 print:hidden">
          <h2 id="boe-form-title" className="text-lg display-soft">
            Draft form
          </h2>
          <p className="text-sm text-ink-2 sm:hidden">Scrolls sideways</p>
        </div>
        <Explain>
          <p className="max-w-[64ch] text-sm text-ink-2 print:hidden">
            Laid out like NBR&apos;s printed SAD. Values are written the way you key them into ASYCUDA World, so
            amounts in the form read {sadAmount(totalTax)}; elsewhere ClearPath writes {bdt(totalTax)}.
          </p>
        </Explain>
        <div
          role="region"
          aria-label="Bill of Entry form, scrolls sideways on small screens"
          aria-busy={working}
          tabIndex={0}
          className={cx(
            "-mx-4 overflow-x-auto px-4 pb-2 transition-opacity duration-150 ease-form sm:mx-0 sm:px-0",
            working && "opacity-60",
          )}
        >
          {draft ? (
            <SadSheet
              draft={draft}
              declaration={declaration}
              live={boe !== undefined}
              items={items}
              ready={ready}
              explain={explain}
              permitBlock={permitBlock ? permitName(permitBlock) : undefined}
            />
          ) : null}
        </div>
      </section>

      <ValidationList checks={checks} titleId={checksTitleId} />

      <div className="flex flex-col gap-3 border-t border-rule pt-5 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <Link
          href={prev.href}
          className="inline-flex h-11 items-center gap-2 self-start rounded-control px-2 text-sm font-medium text-ink-2 transition-[background-color,color] duration-150 ease-form hover:bg-raised hover:text-ink sm:h-9 [&_svg]:size-4"
        >
          <ArrowLeft strokeWidth={1.5} aria-hidden="true" />
          {prev.label}
        </Link>
        <p className="text-sm text-ink-2">You file it in ASYCUDA World</p>
      </div>
    </div>
  );
}
