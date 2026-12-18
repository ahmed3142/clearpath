"use client";

import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { doneSteps, permitsOf, type UploadedDeclaration } from "@/lib/current-declaration";
import { blockingPermits, permitName, unconfirmedLines } from "@/lib/declaration";
import { useDemo } from "@/lib/demo-store";
import { count, usd } from "@/lib/format";
import { useApiReadyToFile, useLiveBoe } from "@/lib/live-declaration";
import { STEPS } from "@/lib/steps";
import { printedTotal } from "@/components/app/rail-values";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "Router, Earbuds, Charger and 2 more" */
const goods = (names: string[]) =>
  names.slice(0, 3).join(", ") + (names.length > 3 ? ` and ${names.length - 3} more` : "");

/** The list while an uploaded invoice is in this tab: that declaration only, with no sample rows. */
export function UploadedQueue({ declaration }: { declaration: UploadedDeclaration }) {
  const { done: walked, hsPick, permitAction } = useDemo();
  const boe = useLiveBoe();
  const apiReady = useApiReadyToFile();
  const { upload, problems, lines, classifications } = declaration;
  const done = doneSteps(declaration, walked);
  const resume = STEPS.find((s) => !done[s.slug]) ?? STEPS[STEPS.length - 1];
  const block = blockingPermits(permitAction, permitsOf(declaration, boe))[0];
  const waiting = unconfirmedLines(hsPick, classifications).length;
  const total = printedTotal(upload);

  const [status, flag] =
    problems.length > 0
      ? ["Draft", `${plural(problems.length, "detail", "details")} still needed`]
      : waiting > 0
        ? ["Draft", `${plural(waiting, "HS code", "HS codes")} to confirm`]
        : block
          ? ["Needs permit", `${permitName(block)} missing`]
          : apiReady && done["bill-of-entry"]
            ? ["Ready to file", "Checked, ready to key into ASYCUDA World"]
            : ["Draft", `Continue at ${resume.label}`];

  const facts: [string, string][] = [
    ["Importer", upload.details.importerName.trim() || "Not entered yet"],
    ["Goods", lines.length > 0 ? goods(lines.map((l) => l.shortName)) : "No lines yet"],
    ["Lines", count(lines.length)],
    ["Invoice total", total === undefined ? "Not read" : usd(total)],
    ["Status", `${status}. ${flag}`],
  ];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-[28px] display sm:text-[36px]">
          Declarations{" "}
          <span lang="bn" className="text-lg font-normal text-ink-2 [font-stretch:100%]">
            ঘোষণা
          </span>
        </h1>
        <p className="mt-1.5 max-w-[64ch] text-sm text-ink-2">
          The invoice you uploaded. It is kept in this browser tab only, one declaration at a time.
        </p>
      </div>
      <section aria-label={declaration.id} className="rounded-panel border border-rule bg-card p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-lg break-words display-soft">{declaration.id}</h2>
            <p className="text-sm break-words text-ink-2">{upload.fileName}</p>
          </div>
          <Button href={resume.href}>
            Continue at {resume.label}
            <ArrowRight aria-hidden="true" />
          </Button>
        </div>
        <dl className="mt-4 grid gap-x-6 gap-y-3 border-t border-rule pt-4 text-sm sm:grid-cols-2 lg:grid-cols-5">
          {facts.map(([term, value]) => (
            <div key={term} className="min-w-0">
              <dt className="text-xs text-ink-2">{term}</dt>
              <dd className="mt-0.5 break-words text-ink">{value}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
