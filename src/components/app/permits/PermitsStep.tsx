"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useDemo } from "@/lib/demo-store";
import { blockingPermits, permitName, permitsToCheck } from "@/lib/declaration";
import { bswFacts, lineItems, permits, type PermitCheck } from "@/lib/sample-data";
import { stepBySlug } from "@/lib/steps";
import { PermitRow } from "./PermitRow";
import { andList, lineNamesForSentence, longDate, permitTone, sortedPermits, type PermitTone } from "./permit-view";
import { sourceLabel } from "./source-label";

// Who the checks are against, in data order: "BTRC, BSTI, CCI&E and the LC-opening bank".
const agencies = Array.from(
  new Set(
    permits
      .filter((p) => p.status !== "not required")
      .map((p) => (p.agencyShort === "Bank" ? `the ${p.agencyFull}` : p.agencyShort)),
  ),
);

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

/** "BTRC import NOC for the Bluetooth earbuds and smartwatch" */
function permitFor(p: PermitCheck): string {
  return `${permitName(p)} for the ${lineNamesForSentence(p)}`;
}

/** The lede's second sentence: what blocks, what is left to confirm, or nothing. */
function ledeStatus(blocking: PermitCheck[], toCheck: PermitCheck[]): string {
  if (blocking.length > 0) {
    return `${permitFor(blocking[0])} is missing, and the shipment will stall at customs without it.`;
  }
  if (toCheck.length > 0) {
    return `Nothing blocks the shipment now. The ${andList(toCheck.map(permitFor))} still ${
      toCheck.length === 1 ? "needs" : "need"
    } your confirmation.`;
  }
  return "Nothing missing is left to apply for.";
}

/** Step 5: which Bangladesh Single Window permits the goods need, and which one will stall the shipment. */
export function PermitsStep() {
  const { permitAction, hsPick, done, markApplied, markDone } = useDemo();
  const [announcement, setAnnouncement] = useState("");
  const headings = useRef(new Map<string, HTMLHeadingElement>());
  const focusAfterApply = useRef<string | null>(null);

  const blocking = blockingPermits(permitAction);
  const toCheck = permitsToCheck(permitAction);
  const tones = permits.map((p) => permitTone(p, permitAction[p.id]));
  const tally = (t: PermitTone) => tones.filter((x) => x === t).length;
  const next = stepBySlug("bill-of-entry");

  // The step is done once nothing shipment-stalling is left un-actioned.
  useEffect(() => {
    if (blocking.length === 0 && !done.permits) markDone("permits");
  }, [blocking.length, done.permits, markDone]);

  // After "Mark as applied" the button is gone, so move focus to that row's heading.
  useEffect(() => {
    const id = focusAfterApply.current;
    if (!id) return;
    focusAfterApply.current = null;
    headings.current.get(id)?.focus();
  }, [permitAction]);

  function apply(id: string) {
    const p = permits.find((x) => x.id === id);
    if (!p) return;
    focusAfterApply.current = id;
    markApplied(id);
    if (p.status !== "missing") {
      // "No permit found" checks: the agent confirms the absence (the store records it as "applied").
      setAnnouncement(`Marked as checked: no permit needed for the ${lineNamesForSentence(p)}.`);
      return;
    }
    const stillBlocking = blockingPermits({ ...permitAction, [id]: "applied" }).length > 0;
    setAnnouncement(`${permitFor(p)} marked as applied.${stillBlocking ? "" : " Nothing blocks the Bill of Entry now."}`);
  }

  const summary = [
    tally("blocking") ? `${tally("blocking")} missing` : null,
    tally("confirm") ? `${tally("confirm")} to confirm` : null,
    tally("applied") ? `${tally("applied")} applied` : null,
    tally("checked") ? `${tally("checked")} checked` : null,
    tally("on-file") ? `${tally("on-file")} on file` : null,
  ].filter(Boolean);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <h1 className="text-[28px] display sm:text-[32px]">
          Bangladesh Single Window check{" "}
          <span lang="bn" className="text-lg font-normal text-ink-2 [font-stretch:100%]">
            {stepBySlug("permits").labelBn}
          </span>
        </h1>
        <p className="max-w-[64ch] text-ink-2">
          {plural(permits.length, "check", "checks")} on the {lineItems.length} invoice lines, across {andList(agencies)}.{" "}
          {ledeStatus(blocking, toCheck)}
        </p>
        <p className="max-w-[64ch] text-sm text-ink-2">
          Since {longDate(bswFacts.mandatoryFrom)}, permits from {bswFacts.organisations} organisations must be submitted
          through BSW for customs clearance. {bswFacts.registration}{" "}
          <a
            href={bswFacts.sources[0]}
            target="_blank"
            rel="noopener noreferrer"
            className="text-form-ink underline decoration-form/40 hover:decoration-form"
          >
            {sourceLabel(bswFacts.sources[0])}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </p>
      </div>

      <section aria-labelledby="permit-list-title" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="permit-list-title" className="text-lg font-semibold [font-stretch:112%]">
            Permit checks
          </h2>
          <p className="text-sm text-ink-2">{summary.join(" · ")}</p>
        </div>
        <ul className="divide-y divide-rule overflow-hidden rounded-card border border-rule">
          {sortedPermits.map((p) => (
            <PermitRow
              key={p.id}
              permit={p}
              tone={permitTone(p, permitAction[p.id])}
              hsPick={hsPick}
              onApply={() => apply(p.id)}
              headingRef={(el) => {
                if (el) headings.current.set(p.id, el);
                else headings.current.delete(p.id);
              }}
            />
          ))}
        </ul>
        <p role="status" aria-live="polite" className="sr-only">
          {announcement}
        </p>
      </section>

      <div className="flex flex-col gap-3 border-t border-rule pt-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-[52ch] text-sm text-ink-2">
          {blocking.length > 0
            ? `The Bill of Entry stays blocked until the ${permitName(blocking[0])} is marked as applied.`
            : "No permit blocks the Bill of Entry."}
        </p>
        <Button href={next.href} variant={blocking.length > 0 ? "secondary" : "primary"}>
          Next: {next.label}
          <ArrowRight aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
