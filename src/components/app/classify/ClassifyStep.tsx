"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CircleAlert, CircleCheck } from "lucide-react";
import { Stamp } from "@/components/sad/Stamp";
import { Button } from "@/components/ui/Button";
import { STEP_BAR } from "@/components/app/step-bar";
import { useDemo } from "@/lib/demo-store";
import { allHsConfirmed, lineByNo, lineKey, resolveHs } from "@/lib/declaration";
import { confidenceBands, hsCandidates, sampleNotes } from "@/lib/sample-data";
import { stepBySlug } from "@/lib/steps";
import { noteText } from "@/lib/format";
import { LineBlock } from "./LineBlock";
import { pressBox33Stamp } from "./stamp-box33";

const TERMS: Array<[string, string]> = [
  [
    "HS code",
    "The number customs uses to identify a product. It sets the duty rates and which permits apply, and it goes in Box 33 of the Bill of Entry.",
  ],
  [
    "First Schedule description",
    "The legal wording of the tariff line, as NBR prints it. A line that reads only “Other” shows its parent heading underneath.",
  ],
  [
    "Confidence",
    `A score from 0 to 1 for each suggested code. Below ${confidenceBands.medium.toFixed(2)} the line waits for you to confirm it. In this prototype the scores are sample numbers, not measured accuracy.`,
  ],
  [
    "TTI",
    "Total tax incidence: all import taxes together as a share of the assessable value. 64.25% means ৳64.25 of tax on every ৳100 of value.",
  ],
];

/** Step 3: confirm an HS code for every invoice line. Confirming the last one stamps Box 33. */
export function ClassifyStep() {
  const demo = useDemo();
  const router = useRouter();
  const [stampTick, setStampTick] = useState(0);
  const [announcement, setAnnouncement] = useState("");
  const estimateId = useId();

  // The line that needs the agent's decision comes first, so it is on the first screen.
  // Ordered by the data's needsReview flag, not by state, so it stays put once confirmed.
  const resolutions = [...hsCandidates]
    .sort((a, b) => Number(b.needsReview) - Number(a.needsReview))
    .map((cls) => ({ cls, hs: resolveHs(cls, demo.hsPick) }));
  const confirmedCount = resolutions.filter((r) => r.hs.confirmed).length;
  const total = resolutions.length;
  const allConfirmed = confirmedCount === total;
  const waiting = resolutions.filter((r) => !r.hs.confirmed);

  // After the confirm that completes the set: the confirm button has unmounted, so focus
  // moves on to the now-enabled "Estimate duty"; then the stamp presses once the rail has
  // re-rendered into its stamped state.
  useEffect(() => {
    if (stampTick === 0) return;
    document.getElementById(estimateId)?.focus();
    const frame = requestAnimationFrame(() => pressBox33Stamp());
    return () => cancelAnimationFrame(frame);
  }, [stampTick, estimateId]);

  function confirm(lineNo: number, code: string) {
    const key = lineKey(lineNo);
    const completes = !allHsConfirmed(demo.hsPick) && allHsConfirmed({ ...demo.hsPick, [key]: code });
    demo.confirmHs(key, code);
    const name = lineByNo(lineNo)?.shortName ?? `line ${lineNo}`;
    if (completes) {
      // Classification is complete: Box 33 fills and is stamped in the draft.
      demo.markDone("classify");
      setStampTick((t) => t + 1);
      setAnnouncement(`${code} confirmed for ${name}. All ${total} HS codes are confirmed and Box 33 is stamped in the draft.`);
    } else {
      setAnnouncement(`${code} confirmed for ${name}.`);
    }
  }

  function estimateDuty() {
    demo.markDone("classify");
    router.push(stepBySlug("duty").href);
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-3">
        <h1 className="text-[28px] display sm:text-[32px]">
          Classify{" "}
          <span lang="bn" className="text-lg font-normal text-ink-2 [font-stretch:100%]">
            এইচএস কোড
          </span>
        </h1>
        <p className="max-w-[64ch] text-ink-2">
          For each invoice line, the three closest codes in the <span className="whitespace-nowrap">FY2026-27</span>{" "}
          operative tariff, each with a confidence and a reason. You confirm the code that goes into Box 33.
        </p>
        {allConfirmed ? (
          <p className="flex items-center gap-2 text-sm text-ink">
            <CircleCheck className="size-4 shrink-0 text-form" strokeWidth={1.5} aria-hidden="true" />
            All {total} codes confirmed. Box 33 is stamped in the Bill of Entry draft.
          </p>
        ) : (
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink">
            <CircleAlert className="size-4 shrink-0 text-carbon-ink" strokeWidth={1.5} aria-hidden="true" />
            <span>
              {confirmedCount} of {total} codes confirmed.
            </span>
            {waiting.map(({ cls }) => (
              <a key={cls.lineNo} href={`#line-${cls.lineNo}`} className="font-medium text-carbon-ink underline">
                {lineByNo(cls.lineNo)?.shortName}, line {cls.lineNo}, needs your confirmation
              </a>
            ))}
          </p>
        )}
      </header>

      {demo.explain ? (
        <section aria-label="Plain-language notes" className="rounded-card bg-raised/60 px-4 py-3">
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {TERMS.map(([term, text]) => (
              <div key={term}>
                <dt className="text-sm font-medium text-ink">{term}</dt>
                <dd className="text-sm text-ink-2">{text}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      <ol className="flex flex-col gap-4">
        {resolutions.map(({ cls, hs }) => {
          const line = lineByNo(cls.lineNo);
          if (!line) return null;
          return (
            <li key={cls.lineNo}>
              <LineBlock cls={cls} line={line} hs={hs} onConfirm={(code) => confirm(cls.lineNo, code)} />
            </li>
          );
        })}
      </ol>

      <div className="flex flex-col gap-1 text-xs text-ink-2">
        <p>{sampleNotes.confidence}</p>
        <p>{noteText(sampleNotes.tariff)}</p>
      </div>

      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>

      <div className={STEP_BAR}>
        <Button id={estimateId} onClick={estimateDuty} disabled={!allConfirmed}>
          Estimate duty
          <ArrowRight aria-hidden="true" />
        </Button>
        <p className="text-sm text-ink-2">
          {allConfirmed
            ? `${total} of ${total} HS codes confirmed`
            : `Confirm ${waiting.length === 1 ? "the last code" : `${waiting.length} more codes`} to estimate duty`}
        </p>
        {allConfirmed ? (
          // Below lg the rail is in a closed drawer, so Box 33's stamp is echoed here, where
          // focus lands after the last confirm. pressBox33Stamp() presses it.
          <span data-box33-echo="" className="lg:hidden">
            <Stamp tone="form" size="sm" text="Box 33 confirmed" />
          </span>
        ) : null}
      </div>
    </div>
  );
}
