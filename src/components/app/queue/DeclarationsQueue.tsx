"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { ArrowRight, FileUp, Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { lineName, permitsOf, SAMPLE_DECLARATION } from "@/lib/current-declaration";
import { useDemo, type DemoState } from "@/lib/demo-store";
import { appMode } from "@/lib/app-mode";
import { allHsConfirmed, blockingPermits, permitName, unconfirmedLines } from "@/lib/declaration";
import { count, usd } from "@/lib/format";
import { useApiReadyToFile, useLiveBoe } from "@/lib/live-declaration";
import { consignment, queue, queueNotes, type PermitCheck, type QueueItem, type QueueStatus } from "@/lib/sample-data";
import { STEPS } from "@/lib/steps";
import { cx } from "@/lib/cx";
import { UploadedQueue } from "./UploadedQueue";
import { ExplainNote, SampleName, shortDate, withoutSampleMark } from "./text";

/** The one consignment that opens in this prototype. Every other row is a sample row. */
const DEMO_ID = consignment.id;

const STATUS_ORDER: QueueStatus[] = ["Draft", "Needs permit", "Ready to file", "Filed", "Assessed"];

/** Status words for the quiet count line: "2 need a permit", "1 needs a permit". */
function countPhrase(status: QueueStatus, n: number): string {
  switch (status) {
    case "Draft":
      return n === 1 ? "draft" : "drafts";
    case "Needs permit":
      return n === 1 ? "needs a permit" : "need a permit";
    case "Ready to file":
      return "ready to file";
    case "Filed":
      return "filed";
    case "Assessed":
      return "assessed";
  }
}

// Status dot: neutral ramp plus form blue for "Ready to file". Stamp red stays reserved for
// the demo's single shipment-stalling block, so "Needs permit" is carried by the darkest ink
// and the flag text, not by a second red.
const dotClass: Record<QueueStatus, string> = {
  Draft: "border border-ink-3 bg-transparent",
  "Needs permit": "bg-ink",
  "Ready to file": "bg-form",
  Filed: "bg-ink-3",
  Assessed: "bg-ink-3",
};

// When the table is wider than the screen, a soft edge shows on the side that has more
// columns. The card-coloured covers scroll with the table ("local") and hide each edge
// once that end is reached; the edges themselves stay put ("scroll").
const scrollEdges = {
  background: [
    "linear-gradient(to right, var(--color-card) 40%, transparent) left / 40px 100% no-repeat local",
    "linear-gradient(to left, var(--color-card) 40%, transparent) right / 40px 100% no-repeat local",
    "linear-gradient(to right, rgb(20 21 25 / 0.09), transparent) left / 16px 100% no-repeat scroll",
    "linear-gradient(to left, rgb(20 21 25 / 0.09), transparent) right / 16px 100% no-repeat scroll",
    "var(--color-card)",
  ].join(", "),
};

/**
 * The demo row follows the walk: "Ready to file" once the draft is, otherwise the sample
 * row's own status, or a draft waiting on the agent once the blocking permit is in.
 */
function demoRow(
  item: QueueItem,
  s: Pick<DemoState, "done" | "hsPick" | "permitAction">,
  permits: readonly PermitCheck[],
  apiReady?: boolean,
): QueueItem {
  const block = blockingPermits(s.permitAction, permits)[0];
  if (block) return { ...item, status: "Needs permit", flag: item.flag ?? `${permitName(block)} missing` };
  if (s.done["bill-of-entry"] && allHsConfirmed(s.hsPick, SAMPLE_DECLARATION.classifications) && apiReady !== false) {
    return { ...item, status: "Ready to file", flag: "Checked, ready to key into ASYCUDA World" };
  }
  const waiting = unconfirmedLines(s.hsPick, SAMPLE_DECLARATION.classifications);
  const codes = waiting.length === 1 ? `HS code for ${lineName(SAMPLE_DECLARATION, waiting[0])}` : `${waiting.length} HS codes`;
  return { ...item, status: "Draft", flag: waiting.length === 0 ? "BTRC NOC received" : `${codes} to confirm` };
}

/** Filed and assessed rows have left the agent's desk: their text steps down to ink-2. */
const settled = (s: QueueStatus) => s === "Filed" || s === "Assessed";

function FreeDays({ item }: { item: QueueItem }) {
  if (item.freeDaysLeft === null) {
    return <span className="text-ink-3">Not landed</span>;
  }
  const n = item.freeDaysLeft;
  // One day or less: set in the strongest ink and weight. No colour: red is the permit block's.
  return (
    <span className={n <= 1 ? "font-semibold text-ink" : "text-ink-2"}>
      {n} {n === 1 ? "day" : "days"}
    </span>
  );
}

/** The declaration in this tab: the agent's own invoice alone, or the sample in its sample queue. */
export function DeclarationsQueue() {
  const { declaration, done } = useDemo();
  if (declaration.kind === "upload") return <UploadedQueue declaration={declaration} />;
  return appMode(declaration, done) === "demo" ? <SampleQueue /> : <EmptyQueue />;
}

/** The page title row: Declarations and its Bangla name, a quiet line, and the page's actions. */
function QueueHead({ sub, children }: { sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="flex flex-wrap items-baseline gap-x-3 text-[32px] display sm:text-[40px]">
          Declarations
          <span lang="bn" className="bn text-lg font-normal text-ink-3 [font-stretch:100%]">
            ঘোষণা
          </span>
        </h1>
        {sub ? <p className="mt-1 text-ink-2">{sub}</p> : null}
      </div>
      {children ? <div className="flex flex-wrap gap-2">{children}</div> : null}
    </div>
  );
}

/** Nothing started: the first screen of the product. */
function EmptyQueue() {
  return (
    <div className="flex flex-col gap-8">
      <QueueHead>
        <Button href={STEPS[0].href} size="lg">
          <Plus aria-hidden="true" />
          New declaration
        </Button>
      </QueueHead>
      <div className="flex flex-col items-center gap-4 rounded-panel border border-dashed border-rule-strong bg-card px-6 py-20 text-center">
        <FileUp className="size-8 text-ink-3" strokeWidth={1.5} aria-hidden="true" />
        <div>
          <p className="text-xl display-soft">No declarations yet</p>
          <p className="mt-1 text-ink-2">Upload a commercial invoice to draft your first Bill of Entry</p>
        </div>
        <Button href={STEPS[0].href} size="lg">
          Upload invoice
          <ArrowRight aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

function SampleQueue() {
  const router = useRouter();
  const { done, hsPick, permitAction, explain } = useDemo();
  const permits = permitsOf(SAMPLE_DECLARATION, useLiveBoe());
  const apiReady = useApiReadyToFile();
  const rows = queue.map((q) =>
    q.id === DEMO_ID ? demoRow(q, { done, hsPick, permitAction }, permits, apiReady) : q,
  );

  // The demo row reopens the declaration where the visitor left it.
  const started = STEPS.some((s) => done[s.slug]);
  const resume = STEPS.find((s) => !done[s.slug]) ?? STEPS[STEPS.length - 1];
  const demoHref = started ? resume.href : STEPS[0].href;
  const demoAction = started ? `Continue at ${resume.label}` : "Open";

  const counts = STATUS_ORDER.map((s) => ({ status: s, n: rows.filter((q) => q.status === s).length })).filter(
    (c) => c.n > 0,
  );

  return (
    <div className="flex flex-col gap-6">
      <QueueHead
        sub={
          <>
            <SampleName value={consignment.cfAgent.name} /> · {consignment.customsOffice.name}
          </>
        }
      >
        <Button href={demoHref} size="lg">
          {started ? `Continue ${DEMO_ID}` : `Open ${DEMO_ID}`}
          <ArrowRight aria-hidden="true" />
        </Button>
      </QueueHead>

      <p className="text-sm text-ink-2">
        <span className="font-medium text-ink">{count(queue.length)}</span> in the queue:{" "}
        {counts.map((c, i) => (
          <span key={c.status}>
            <span className="font-medium text-ink">{c.n}</span> {countPhrase(c.status, c.n)}
            {i < counts.length - 1 ? ", " : ""}
          </span>
        ))}
      </p>

      {explain ? (
        <div className="grid gap-3 md:grid-cols-2">
          <ExplainNote title="What the statuses mean">
            <p>Draft: documents are in, the Bill of Entry is not finished.</p>
            <p>Needs permit: an agency permit the goods need is not on file yet, so the declaration cannot clear.</p>
            <p>Ready to file: the draft passed its checks and can be keyed into ASYCUDA World.</p>
            <p>Filed, then assessed: customs has the Bill of Entry; once assessed, duty is due.</p>
          </ExplainNote>
          <ExplainNote title="Free days before demurrage">
            <p>
              After a vessel lands, the port and shipping line allow a few free days. After that they charge for every
              extra day the cargo waits, which is demurrage. Rows with one day or less are set in bold.
            </p>
          </ExplainNote>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-panel border border-rule bg-card">
        <div className="relative overflow-x-auto" style={scrollEdges}>
          <table className="w-full min-w-[1100px] border-collapse text-left text-sm">
            <caption className="sr-only">
              Declarations in the queue. Only {DEMO_ID} opens in the demo.
            </caption>
            <thead>
              <tr className="border-b border-rule text-xs text-ink-2">
                <th scope="col" className="py-2.5 pr-3 pl-5 font-medium">
                  Ref
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  Importer
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  Vessel and ETA
                </th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">
                  Lines
                </th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">
                  Invoice value
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  Status
                </th>
                <th scope="col" className="w-[120px] px-3 py-2.5 text-right font-medium">
                  Free days
                </th>
                <th scope="col" className="py-2.5 pr-5 pl-3 font-medium">
                  <span className="sr-only">Action</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((item) => {
                const isDemo = item.id === DEMO_ID;
                const quiet = settled(item.status);
                return (
                  <tr
                    key={item.id}
                    title={isDemo ? undefined : `Only ${DEMO_ID} opens in the demo`}
                    onClick={isDemo ? () => router.push(demoHref) : undefined}
                    className={cx(
                      "group border-b border-rule align-top last:border-b-0",
                      isDemo ? "cursor-pointer transition-colors duration-150 ease-form hover:bg-paper" : "cursor-default",
                    )}
                  >
                    <td className="py-3.5 pr-3 pl-5 whitespace-nowrap">
                      {isDemo ? (
                        <Link
                          href={demoHref}
                          onClick={(e) => e.stopPropagation()}
                          className="rounded-[4px] font-medium text-form-ink underline decoration-form/40 hover:decoration-form"
                        >
                          {item.id}
                          <span className="sr-only">, open</span>
                        </Link>
                      ) : (
                        <span className={quiet ? "text-ink-2" : "text-ink"}>{item.id}</span>
                      )}
                    </td>
                    <td className="max-w-[300px] min-w-[240px] px-3 py-3.5">
                      <span className={cx("block font-medium", quiet ? "text-ink-2" : "text-ink")}>
                        <SampleName value={item.importer} />
                      </span>
                      <span className="mt-0.5 block text-xs text-ink-2">
                        {item.goods}
                      </span>
                    </td>
                    <td className="px-3 py-3.5 whitespace-nowrap">
                      <span className={cx("block", quiet ? "text-ink-2" : "text-ink")}>{withoutSampleMark(item.vessel)}</span>
                      <span className="mt-0.5 block text-xs text-ink-2">
                        {item.landed ? "Landed" : "ETA"} {shortDate(item.eta)}
                      </span>
                    </td>
                    <td className={cx("px-3 py-3.5 text-right", quiet ? "text-ink-2" : "text-ink")}>{count(item.lines)}</td>
                    <td className={cx("px-3 py-3.5 text-right whitespace-nowrap", quiet ? "text-ink-2" : "text-ink")}>
                      {usd(item.valueUsd)}
                    </td>
                    <td className="w-[300px] px-3 py-3.5">
                      <span className="flex items-center gap-2">
                        <span aria-hidden="true" className={cx("size-2 shrink-0 rounded-full", dotClass[item.status])} />
                        <span className={cx("font-medium", item.status === "Draft" || quiet ? "text-ink-2" : "text-ink")}>
                          {item.status}
                        </span>
                      </span>
                      {item.flag ? <span className="mt-0.5 block pl-4 text-xs text-ink-2">{item.flag}</span> : null}
                      {item.beRef ? (
                        <span className="mt-0.5 block pl-4 text-xs text-ink-2">
                          B/E {withoutSampleMark(item.beRef)}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-3.5 text-right whitespace-nowrap">
                      <FreeDays item={item} />
                    </td>
                    <td className="py-3.5 pr-5 pl-3 text-right whitespace-nowrap">
                      {isDemo ? (
                        <span
                          aria-hidden="true"
                          className="inline-flex items-center gap-1.5 text-sm font-medium text-form-ink"
                        >
                          {demoAction}
                          <ArrowRight className="size-4" strokeWidth={1.5} />
                        </span>
                      ) : (
                        <span className="sr-only">Not available in the demo</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="space-y-1 text-xs text-ink-2">
        <p>Only {DEMO_ID} opens in the demo</p>
        {explain ? (
          <>
            <p>{queueNotes.freeDays}</p>
            <p>{queueNotes.beRef}</p>
          </>
        ) : null}
      </div>
    </div>
  );
}
