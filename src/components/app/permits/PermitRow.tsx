"use client";

import { useId, type ReactNode, type Ref } from "react";
import { Check } from "lucide-react";
import { Explain } from "@/components/app/Explain";
import { withoutSampleMark } from "@/components/app/queue/text";
import { Stamp } from "@/components/sad/Stamp";
import { Button } from "@/components/ui/Button";
import { cx } from "@/lib/cx";
import { useDemo } from "@/lib/demo-store";
import type { PermitCheck } from "@/lib/sample-data";
import { OpenBswLink } from "./OpenBswLink";
import { onFileReference, triggerLines, type PermitTone } from "./permit-view";
import { SourceLinks } from "./SourceLinks";

type PermitRowProps = {
  permit: PermitCheck;
  tone: PermitTone;
  hsPick: Record<string, string>;
  /** Show the agency's full name and the document's full title (Explain terms). */
  explain: boolean;
  onApply: () => void;
  /** Takes the mark back. Only on an uploaded declaration, which has no "Reset demo". */
  onUndo?: () => void;
  /** The first permit that blocks: the only one stamped in red, since one is enough to stall. */
  first: boolean;
  /** Focus lands on the heading after "Mark NOC received" removes the button. */
  headingRef?: Ref<HTMLHeadingElement>;
};

/**
 * "Enlistment certificate (radio equipment importer), valid 2 years" → ["Enlistment certificate",
 * " (radio equipment importer), valid 2 years"]. The rest shows with Explain terms; joined, the two
 * are the document's name verbatim. A bare abbreviation in brackets, "(IRC)", stays in the name.
 */
function splitTitle(doc: string): [string, string] {
  const colon = doc.indexOf(":");
  const paren = doc.search(/ \((?![A-Z&/]{2,6}\)$)/);
  const at = [colon, paren].filter((i) => i > 0).sort((a, b) => a - b)[0];
  return at === undefined ? [doc, ""] : [doc.slice(0, at), doc.slice(at)];
}

/** A short caveat on a value: "Unverified". */
function Tag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-cell bg-raised px-1.5 text-xs leading-5 font-medium text-ink-2">
      {children}
    </span>
  );
}

/** Carbon chip for "needs your confirmation", the same wording the rail uses. */
function ConfirmChip() {
  return (
    <span className="inline-flex items-center rounded-cell bg-carbon-tint px-2 py-0.5 text-sm font-medium text-carbon-ink">
      Needs your confirmation
    </span>
  );
}

function Status({ permit, tone, uploaded, first }: { permit: PermitCheck; tone: PermitTone; uploaded: boolean; first: boolean }) {
  const line = "flex flex-wrap items-center gap-x-2 gap-y-1 md:flex-col md:items-end";
  switch (tone) {
    case "blocking":
      return first ? (
        <p className={line}>
          <Stamp tone="stamp" text="Missing" />
          <span className="sr-only">: </span>
          <span className="text-sm font-medium text-stamp">Will stall at customs</span>
        </p>
      ) : (
        <p className={line}>
          <span className="text-base font-medium text-ink">Missing</span>
          <span className="text-sm text-ink-2">Needed before filing</span>
        </p>
      );
    case "confirm":
      return (
        <p className={line}>
          <ConfirmChip />
          <span className="text-sm text-ink-2">{permit.status === "missing" ? "Not on file" : "No permit found"}</span>
        </p>
      );
    case "applied":
      // Applying for a NOC is not holding one: the demo's action records that it arrived.
      return (
        <p className={line}>
          <Stamp tone="form" size="sm" text={permit.document.startsWith("NOC") ? "NOC received" : uploaded ? "On file" : "Received"} />
          <span className="text-sm text-ink-2">Marked by you</span>
        </p>
      );
    case "checked":
      return (
        <p className={line}>
          <span className="flex items-center gap-1 text-base font-medium text-ink">
            <Check className="size-4 text-ink-2" strokeWidth={1.5} aria-hidden="true" />
            Checked
          </span>
          <span className="text-sm text-ink-2">By you</span>
        </p>
      );
    case "on-file":
      return (
        <p className="flex items-center gap-1.5 text-base text-ink-2">
          <Check className="size-4 text-form" strokeWidth={1.5} aria-hidden="true" />
          On file
        </p>
      );
    case "none":
      return <p className="text-base text-ink-2">Nothing to apply for</p>;
  }
}

/** One BSW / agency check: who issues it, the document, the lines it covers, its BSW code and what to do. */
export function PermitRow({ permit, tone, hsPick, explain, onApply, onUndo, first, headingRef }: PermitRowProps) {
  const headingId = useId();
  const { declaration } = useDemo();
  const uploaded = declaration.kind === "upload";
  const lines = triggerLines(declaration, permit, hsPick);
  // The sample importer's own document numbers: never shown on an uploaded declaration.
  const held = tone === "on-file" && !uploaded ? onFileReference(permit) : undefined;
  const ref = held ? withoutSampleMark(held).replace(/\bSample (?=Commercial Bank)/, "") : undefined;
  const canApply = tone === "blocking" || (tone === "confirm" && permit.status === "missing");
  // "No permit found" can't be applied for on BSW; the agent confirms the absence instead.
  const canCheck = tone === "confirm" && permit.status !== "missing";
  const [title, titleRest] = splitTitle(permit.document);
  const unverifiedCode = /unverified/i.test(permit.clpCodeNote ?? "");

  const actions = canApply ? (
    <>
      {/* Some documents, such as the IRC and the L/C, are not applied for on BSW. */}
      {!uploaded || /single window|bsw/i.test(permit.whereToApply) ? <OpenBswLink /> : null}
      <Button variant={tone === "blocking" && first ? "primary" : "secondary"} onClick={onApply}>
        {permit.document.startsWith("NOC") ? "Mark NOC received" : uploaded ? "Mark on file" : "Mark received"}
      </Button>
    </>
  ) : canCheck ? (
    <Button variant="secondary" onClick={onApply}>
      Mark as checked
    </Button>
  ) : onUndo && (tone === "applied" || tone === "checked") ? (
    <Button variant="quiet" onClick={onUndo}>
      Undo
      <span className="sr-only"> the mark on {permit.document}</span>
    </Button>
  ) : null;

  return (
    <li
      className={cx(
        "px-4 py-4 transition-colors duration-150 ease-form sm:px-5",
        tone === "blocking" && first ? "bg-stamp-tint" : "bg-card",
      )}
    >
      <article
        aria-labelledby={headingId}
        className="grid grid-cols-1 gap-x-8 gap-y-3 [grid-template-areas:'head'_'status'_'meta'_'actions'] md:grid-cols-[minmax(0,1fr)_auto] md:[grid-template-areas:'head_status'_'meta_actions']"
      >
        <div className="flex min-w-0 flex-col gap-0.5 [grid-area:head]">
          {/* The short name only; the full agency name is a plain-language note (Explain terms). */}
          <p className="text-sm text-ink-2">
            {permit.agencyShort}
            {explain ? <span> · {permit.agencyFull}</span> : <span className="sr-only">, {permit.agencyFull}</span>}
          </p>
          <h3
            id={headingId}
            ref={headingRef}
            tabIndex={-1}
            className="max-w-[60ch] text-base leading-snug font-medium text-ink focus-visible:outline-offset-4"
          >
            {title}
            {titleRest ? (
              <span className={explain ? "font-normal text-ink-2" : "sr-only"}>{titleRest}</span>
            ) : null}
          </h3>
        </div>

        <div className="[grid-area:status] md:text-right">
          <Status permit={permit} tone={tone} uploaded={uploaded} first={first} />
        </div>

        <dl className="grid min-w-0 grid-cols-[72px_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm [grid-area:meta]">
          <dt className="text-ink-2">{lines === "all" || permit.lines.length > 1 ? "Lines" : "Line"}</dt>
          <dd className="min-w-0 text-ink">
            {lines === "all" ? (
              <>{declaration.lines.length === 1 ? "The only line" : `All ${declaration.lines.length} lines`}</>
            ) : (
              <ul className="flex flex-col gap-0.5">
                {lines.map((l) => (
                  <li key={l.lineNo} className="grid grid-cols-[16px_minmax(0,1fr)] gap-x-2">
                    <span className="text-ink-3 tabular-nums">{l.lineNo}</span>
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      <span>{l.name}</span>
                      {l.hs ? <span className="text-ink-2 tabular-nums">HS {l.hs}</span> : null}
                    </span>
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
              <dd className="flex flex-wrap items-center gap-2 text-ink">
                <span className="tabular-nums">CLP {permit.clpCode}</span>
                {unverifiedCode ? <Tag>Unverified</Tag> : null}
              </dd>
            </>
          ) : null}

          {/* The reasoning behind the check, for anyone who wants it (Explain terms). */}
          <Explain>
            {permit.clpCodeNote ? (
              <>
                <dt className="text-ink-2">Code note</dt>
                <dd className="max-w-[68ch] text-ink-2">{permit.clpCodeNote}</dd>
              </>
            ) : null}
            <dt className="text-ink-2">Rule</dt>
            <dd className="max-w-[68ch] text-ink-2">{permit.reason}</dd>
            <dt className="text-ink-2">Apply at</dt>
            <dd className="text-ink-2">{permit.whereToApply}</dd>
          </Explain>

          {permit.sources.length > 0 ? (
            <>
              <dt className="text-ink-2">{permit.sources.length > 1 ? "Sources" : "Source"}</dt>
              <dd>
                <SourceLinks sources={permit.sources} />
              </dd>
            </>
          ) : null}
        </dl>

        {actions ? (
          <div className="flex flex-wrap items-center gap-3 self-end [grid-area:actions] md:justify-end">{actions}</div>
        ) : null}
      </article>
    </li>
  );
}
