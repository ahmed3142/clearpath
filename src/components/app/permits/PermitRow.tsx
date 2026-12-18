"use client";

import { useId, type Ref } from "react";
import { Check } from "lucide-react";
import { Stamp } from "@/components/sad/Stamp";
import { Button } from "@/components/ui/Button";
import { cx } from "@/lib/cx";
import { useDemo } from "@/lib/demo-store";
import type { PermitCheck } from "@/lib/sample-data";
import { OpenBswLink } from "./OpenBswLink";
import { onFileReference, triggerLines, type PermitTone } from "./permit-view";
import { sourceLabel } from "./source-label";

type PermitRowProps = {
  permit: PermitCheck;
  tone: PermitTone;
  hsPick: Record<string, string>;
  /** Show the agency's full name (Explain terms). */
  explain: boolean;
  onApply: () => void;
  /** Takes the mark back. Only on an uploaded declaration, which has no "Reset demo". */
  onUndo?: () => void;
  /** The first permit that blocks: the only one stamped in red, since one is enough to stall. */
  first: boolean;
  /** Focus lands on the heading after "Mark NOC as received" removes the button. */
  headingRef?: Ref<HTMLHeadingElement>;
};

const rowTone: Record<PermitTone, string> = {
  blocking: "bg-stamp-tint",
  confirm: "bg-card",
  applied: "bg-card",
  checked: "bg-card",
  "on-file": "bg-card",
  none: "bg-card",
};

/** Carbon chip for "needs your confirmation", the same wording the rail uses. */
function ConfirmChip() {
  return (
    <span className="inline-flex items-center rounded-cell bg-carbon-tint px-1.5 py-0.5 text-xs font-medium text-carbon-ink">
      Needs your confirmation
    </span>
  );
}

function Status({ permit, tone, uploaded, first }: { permit: PermitCheck; tone: PermitTone; uploaded: boolean; first: boolean }) {
  switch (tone) {
    case "blocking":
      return first ? (
        <p className="flex flex-col items-start gap-2 sm:items-end">
          <Stamp tone="stamp" text="Missing" />
          <span className="sr-only">: </span>
          <span className="text-sm font-medium text-stamp">This shipment will stall at customs</span>
        </p>
      ) : (
        <p className="flex flex-col items-start gap-1 sm:items-end">
          <span className="text-sm font-medium text-ink">Missing</span>
          <span className="text-sm text-ink-2">Needed before you file</span>
        </p>
      );
    case "confirm":
      return (
        <p className="flex flex-col items-start gap-1 sm:items-end">
          <ConfirmChip />
          <span className="text-sm text-ink-2">{permit.status === "missing" ? "Not on file" : "No permit found"}</span>
        </p>
      );
    case "applied":
      // Applying for a NOC is not holding one: the demo's action records that it arrived.
      return (
        <p className="flex flex-col items-start gap-2 sm:items-end">
          <Stamp tone="form" size="sm" text={permit.document.startsWith("NOC") ? "NOC received" : uploaded ? "On file" : "Received"} />
          <span className="text-sm text-ink-2">{uploaded ? "Marked by you" : "Marked as received in this demo"}</span>
        </p>
      );
    case "checked":
      return (
        <p className="flex flex-col items-start gap-1 sm:items-end">
          <span className="flex items-center gap-1 text-sm font-medium text-ink">
            <Check className="size-4 text-ink-2" strokeWidth={1.5} aria-hidden="true" />
            Checked
          </span>
          <span className="text-sm text-ink-2">You checked these lines yourself</span>
        </p>
      );
    case "on-file":
      return (
        <p className="flex items-center gap-1 text-sm font-medium text-ink">
          <Check className="size-4 text-ink-2" strokeWidth={1.5} aria-hidden="true" />
          On file
        </p>
      );
    case "none":
      return <p className="text-sm text-ink-2">Nothing to apply for</p>;
  }
}

/** One BSW / agency check: who issues it, what the document is, which lines trigger it, the rule and its sources. */
export function PermitRow({ permit, tone, hsPick, explain, onApply, onUndo, first, headingRef }: PermitRowProps) {
  const headingId = useId();
  const { declaration } = useDemo();
  const uploaded = declaration.kind === "upload";
  const lines = triggerLines(declaration, permit, hsPick);
  // The sample importer's own document numbers: never shown on an uploaded declaration.
  const ref = tone === "on-file" && !uploaded ? onFileReference(permit) : undefined;
  const canApply = tone === "blocking" || (tone === "confirm" && permit.status === "missing");
  // "No permit found" can't be applied for on BSW; the agent confirms the absence instead.
  const canCheck = tone === "confirm" && permit.status !== "missing";

  return (
    <li className={cx("px-4 py-5 transition-[background-color] duration-150 ease-form sm:px-5", tone === "blocking" && !first ? "bg-card" : rowTone[tone])}>
      <article aria-labelledby={headingId} className="grid gap-x-6 gap-y-3 sm:grid-cols-[96px_minmax(0,1fr)]">
        <div className="flex flex-col-reverse gap-2 sm:col-start-2 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
          <h3
            id={headingId}
            ref={headingRef}
            tabIndex={-1}
            className="max-w-[48ch] text-base leading-snug font-medium text-ink focus-visible:outline-offset-4"
          >
            {permit.document}
          </h3>
          <div className="shrink-0 sm:max-w-[200px] sm:text-right">
            <Status permit={permit} tone={tone} uploaded={uploaded} first={first} />
          </div>
        </div>

        {/* The short name only; the full agency name is a plain-language note (Explain terms). */}
        <p className="flex flex-col text-sm sm:col-start-1 sm:row-span-2 sm:row-start-1">
          <span className="font-medium text-ink">
            {permit.agencyShort}
            {explain ? null : <span className="sr-only">, {permit.agencyFull}</span>}
          </span>
          {explain ? <span className="text-ink-2">{permit.agencyFull}</span> : null}
        </p>

        <div className="flex min-w-0 flex-col gap-4 sm:col-start-2">
          <dl className="grid grid-cols-[88px_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
            <dt className="text-ink-2">{lines === "all" || permit.lines.length > 1 ? "Lines" : "Line"}</dt>
            <dd className="min-w-0 text-ink">
              {lines === "all" ? (
                <>{declaration.lines.length === 1 ? "The only line" : `All ${declaration.lines.length} lines`}</>
              ) : (
                <ul className="flex flex-col gap-0.5">
                  {lines.map((l) => (
                    <li key={l.lineNo} className="flex flex-wrap items-baseline gap-x-2">
                      <span className="text-ink-2">{l.lineNo}</span>
                      <span>{l.name}</span>
                      {l.hs ? <span className="text-ink-2">HS {l.hs}</span> : null}
                    </li>
                  ))}
                </ul>
              )}
            </dd>

            {ref ? (
              <>
                <dt className="text-ink-2">Held</dt>
                <dd className="text-ink">{ref}</dd>
              </>
            ) : null}

            {permit.clpCode ? (
              <>
                <dt className="text-ink-2">BSW code</dt>
                <dd className="text-ink">
                  CLP {permit.clpCode}
                  {permit.clpCodeNote ? <span className="mt-0.5 block text-xs text-ink-2">{permit.clpCodeNote}</span> : null}
                </dd>
              </>
            ) : permit.clpCodeNote ? (
              <>
                <dt className="text-ink-2">BSW code</dt>
                <dd className="text-xs leading-5 text-ink-2">{permit.clpCodeNote}</dd>
              </>
            ) : null}

            <dt className="text-ink-2">Rule</dt>
            <dd className="max-w-[68ch] text-ink-2">{permit.reason}</dd>

            <dt className="text-ink-2">Apply at</dt>
            <dd className="text-ink">{permit.whereToApply}</dd>

            {permit.sources.length > 0 && (
              <>
                <dt className="text-ink-2">{permit.sources.length > 1 ? "Sources" : "Source"}</dt>
                <dd>
                  <ul className="flex flex-wrap gap-x-3 gap-y-1">
                    {permit.sources.map((s) => (
                      <li key={s}>
                        <a
                          href={s}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-ink underline decoration-rule-strong hover:decoration-ink"
                        >
                          {sourceLabel(s)}
                          <span className="sr-only"> (opens in a new tab)</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </dd>
              </>
            )}
          </dl>

          {canApply ? (
            <div className="flex flex-wrap items-center gap-3">
              {/* Some documents, such as the IRC and the L/C, are not applied for on BSW. */}
              {!uploaded || /single window|bsw/i.test(permit.whereToApply) ? <OpenBswLink /> : null}
              <Button variant={tone === "blocking" && first ? "primary" : "secondary"} onClick={onApply}>
                {permit.document.startsWith("NOC")
                  ? "Mark NOC as received"
                  : uploaded
                    ? "Mark as on file"
                    : "Mark permit as received"}
              </Button>
            </div>
          ) : canCheck ? (
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="secondary" onClick={onApply}>
                Mark as checked
              </Button>
            </div>
          ) : onUndo && (tone === "applied" || tone === "checked") ? (
            <div>
              <Button variant="quiet" onClick={onUndo}>
                Undo
                <span className="sr-only"> the mark on {permit.document}</span>
              </Button>
            </div>
          ) : null}
        </div>
      </article>
    </li>
  );
}
