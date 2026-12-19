"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { DraftPending, useDraftPending } from "@/components/app/DraftPending";
import { LiveStatus } from "@/components/app/LiveStatus";
import { STEP_BAR } from "@/components/app/step-bar";
import { useDemo } from "@/lib/demo-store";
import { blockingPermits, linesOfDocument, permitActionFor, permitName, permitsToCheck } from "@/lib/declaration";
import { permitsOf, type CurrentDeclaration } from "@/lib/current-declaration";
import { useLiveBoe, useLiveDeclaration } from "@/lib/live-declaration";
import { bswFacts, type PermitCheck } from "@/lib/sample-data";
import { stepBySlug } from "@/lib/steps";
import { PermitRow } from "./PermitRow";
import { andList, goodsOf, longDate, permitTone, sortedPermits, type PermitTone } from "./permit-view";
import { sourceLabel } from "./source-label";

// Who the checks are against, in data order: "BTRC, BSTI, CCI&E and the L/C-opening bank".
// The UI spells the document "L/C" throughout, as the invoice prints it.
function agenciesOf(permits: readonly PermitCheck[]): string[] {
  return Array.from(
    new Set(
      permits
        .filter((p) => p.status !== "not required")
        .map((p) => (p.agencyShort === "Bank" ? "the L/C-opening bank" : p.agencyShort)),
    ),
  );
}

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

/** "BTRC import NOC for the Bluetooth earbuds and smartwatch" */
function permitFor(declaration: CurrentDeclaration, p: PermitCheck): string {
  return `${permitName(p)} for ${goodsOf(declaration, p)}`;
}

/** The lede's second sentence: what blocks, what is left to confirm, or nothing. */
function ledeStatus(declaration: CurrentDeclaration, blocking: PermitCheck[], toCheck: PermitCheck[]): string {
  const name = (p: PermitCheck) => permitFor(declaration, p);
  if (blocking.length > 0) {
    const more = blocking.length > 1 ? ` ${blocking.length - 1} more below must be on file too.` : "";
    return `${name(blocking[0])} is missing, and the shipment will stall at customs without it.${more}`;
  }
  if (toCheck.length > 0) {
    return `No permit blocks the Bill of Entry. The ${andList(toCheck.map(name))} still ${
      toCheck.length === 1 ? "needs" : "need"
    } your confirmation.`;
  }
  return "Nothing missing is left to apply for.";
}

/** Step 5: which Bangladesh Single Window permits the goods need, and which one will stall the shipment. */
export function PermitsStep() {
  return useDraftPending() ? <DraftPending slug="permits" /> : <Permits />;
}

function Permits() {
  const { declaration, permitAction, hsPick, done, explain, markApplied, unmarkApplied, markDone } = useDemo();
  const uploaded = declaration.kind === "upload";
  const [announcement, setAnnouncement] = useState("");
  const headings = useRef(new Map<string, HTMLHeadingElement>());
  const focusAfterApply = useRef<string | null>(null);

  const boe = useLiveBoe();
  const working = useLiveDeclaration().status === "loading";
  const permits = permitsOf(declaration, boe);
  const blocking = blockingPermits(permitAction, permits);
  const toCheck = permitsToCheck(permitAction, permits);
  const tones = permits.map((p) => permitTone(p, permitActionFor(permitAction, p.id)));
  const tally = (t: PermitTone) => tones.filter((x) => x === t).length;
  const next = stepBySlug("bill-of-entry");

  // The step is done once nothing shipment-stalling is left un-actioned. While the API works, the
  // checks on screen may be for earlier goods or marks.
  useEffect(() => {
    if (!working && blocking.length === 0 && !done.permits) markDone("permits");
  }, [working, blocking.length, done.permits, markDone]);

  // After "Mark NOC as received" the button is gone, so move focus to that row's heading.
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
    markApplied(id, linesOfDocument(permits, id));
    if (p.status !== "missing") {
      // "No permit found" checks: the agent confirms the absence (the store records it as "applied").
      setAnnouncement(`Marked as checked: no permit found for ${goodsOf(declaration, p)} in the rules we checked.`);
      return;
    }
    const stillBlocking = blockingPermits({ ...permitAction, [id]: "applied" }, permits).length > 0;
    setAnnouncement(`${permitFor(declaration, p)} marked as ${uploaded ? "on file" : "received"}.${stillBlocking ? "" : " No permit blocks the Bill of Entry now."}`);
  }

  function undo(p: PermitCheck) {
    focusAfterApply.current = p.id;
    unmarkApplied(p.id);
    setAnnouncement(`${permitName(p)} is no longer marked.`);
  }

  const summary = [
    tally("blocking") ? `${tally("blocking")} missing` : null,
    tally("confirm") ? `${tally("confirm")} to confirm` : null,
    tally("applied") ? `${tally("applied")} ${uploaded ? "marked by you" : "received"}` : null,
    tally("checked") ? `${tally("checked")} checked` : null,
    tally("on-file") ? `${tally("on-file")} on file` : null,
  ].filter(Boolean);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <h1 className="text-[28px] display sm:text-[32px]">
          {stepBySlug("permits").label}{" "}
          <span lang="bn" className="text-lg font-normal text-ink-2 [font-stretch:100%]">
            {stepBySlug("permits").labelBn}
          </span>
        </h1>
        <p className="max-w-[64ch] text-ink-2">
          Bangladesh Single Window (BSW): {plural(permits.length, "check", "checks")} on the{" "}
          {plural(declaration.lines.length, "invoice line", "invoice lines")}, across {andList(agenciesOf(permits))}. {ledeStatus(declaration, blocking, toCheck)}
        </p>
        <LiveStatus />
        {uploaded ? (
          <p className="max-w-[64ch] text-sm text-ink-2">
            ClearPath does not know which documents the importer already holds. Mark each one that is on file.
          </p>
        ) : null}
        <p className="max-w-[64ch] text-sm text-ink-2">
          Since {longDate(bswFacts.mandatoryFrom)}, permits from {bswFacts.organisations} organisations must be submitted
          through BSW for customs clearance. {bswFacts.registration}{" "}
          <a
            href={bswFacts.sources[0]}
            target="_blank"
            rel="noopener noreferrer"
            className="text-ink underline decoration-rule-strong hover:decoration-ink"
          >
            {sourceLabel(bswFacts.sources[0])}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </p>
      </div>

      <section aria-labelledby="permit-list-title" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="permit-list-title" className="text-lg display-soft">
            Permit checks
          </h2>
          <p className="text-sm text-ink-2">{summary.join(" · ")}</p>
        </div>
        <ul className="divide-y divide-rule overflow-hidden rounded-card border border-rule">
          {sortedPermits(permits, permitAction).map((p) => (
            <PermitRow
              key={p.id}
              permit={p}
              tone={permitTone(p, permitActionFor(permitAction, p.id))}
              hsPick={hsPick}
              explain={explain}
              onApply={() => apply(p.id)}
              onUndo={uploaded ? () => undo(p) : undefined}
              first={blocking[0]?.id === p.id}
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

      <div className={STEP_BAR}>
        <Button href={next.href} variant={blocking.length > 0 ? "secondary" : "primary"}>
          Draft the {next.label}
          <ArrowRight aria-hidden="true" />
        </Button>
        <p className="max-w-[52ch] text-sm text-ink-2">
          {blocking.length > 0
            ? `The Bill of Entry stays blocked until the ${permitName(blocking[0])} is on file${blocking.length > 1 ? `, and ${blocking.length - 1} more` : ""}`
            : "No permit blocks the Bill of Entry"}
        </p>
      </div>
    </div>
  );
}
