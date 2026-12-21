import Link from "next/link";
import { ChevronDown, CircleCheck, CircleHelp, CircleX, TriangleAlert, type LucideIcon } from "lucide-react";
import { cx } from "@/lib/cx";
import { lineName } from "@/lib/current-declaration";
import { useDemo } from "@/lib/demo-store";
import { Explain } from "@/components/app/Explain";
import { sourceLabel, sourceShort } from "@/components/app/permits/source-label";
import { boxAnchor, type CheckKind, type CheckView } from "./boe-model";

/** The full checks list's anchor, so the status panel above the form can link down to it. */
export const CHECKS_ANCHOR = "checks";

// Every result reads as icon + word, never colour alone. Red only for the fail (the BTRC
// block), carbon only for "needs your confirmation"; warnings and passes stay neutral.
export const KIND: Record<CheckKind, { label: string; Icon: LucideIcon; icon: string; text: string }> = {
  fail: { label: "Fail", Icon: CircleX, icon: "text-stamp", text: "text-stamp" },
  confirm: { label: "Needs your confirmation", Icon: CircleHelp, icon: "text-carbon-ink", text: "text-carbon-ink" },
  warn: { label: "Warning", Icon: TriangleAlert, icon: "text-ink-2", text: "text-ink-2" },
  pass: { label: "Pass", Icon: CircleCheck, icon: "text-ink-3", text: "text-ink-3" },
};

function CheckRow({ c }: { c: CheckView }) {
  const { declaration } = useDemo();
  const k = KIND[c.kind];
  const anchorLine = c.lines.length > 0 ? c.lines[0] : undefined;
  return (
    <li className="grid grid-cols-[16px_minmax(0,1fr)] gap-x-3 py-3">
      <k.Icon className={cx("mt-0.5 size-4", k.icon)} strokeWidth={1.5} aria-hidden="true" />
      <div className="flex min-w-0 flex-col gap-1 md:grid md:grid-cols-[minmax(0,1fr)_auto] md:gap-x-6">
        <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className={cx("font-medium", c.kind === "pass" ? "text-ink-2" : "text-ink")}>{c.title}</span>
          {c.kind === "confirm" ? (
            <span className="rounded-cell bg-carbon-tint px-1.5 py-0.5 text-xs font-medium text-carbon-ink">{k.label}</span>
          ) : (
            <span className={cx("text-xs font-medium", k.text)}>{k.label}</span>
          )}
        </p>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-2 md:justify-end md:pt-1">
          {c.sadBoxes.map((b) => (
            <a
              key={b}
              href={`#${boxAnchor(b, anchorLine)}`}
              className="text-ink underline decoration-rule-strong underline-offset-2 hover:decoration-ink"
            >
              Box {b}
            </a>
          ))}
          {c.lines.length > 0 && c.lines.length < declaration.lines.length ? (
            <span>{c.lines.map((n) => lineName(declaration, n)).join(", ")}</span>
          ) : null}
          {c.source ? (
            <a
              href={c.source}
              target="_blank"
              rel="noopener noreferrer"
              title={sourceLabel(c.source)}
              aria-label={`${sourceLabel(c.source)} (opens in a new tab)`}
              className="underline decoration-rule-strong underline-offset-2 hover:text-ink hover:decoration-ink"
            >
              {sourceShort(c.source)}
            </a>
          ) : null}
        </p>
        <Explain>
          <p className="max-w-[70ch] text-sm text-ink-2 md:col-span-2">{c.detail}</p>
        </Explain>
        {c.fix ? (
          <p className="mt-1 md:col-span-2">
            <Link
              href={c.fix.href}
              className="inline-flex h-11 items-center rounded-control border border-rule-strong bg-card px-3.5 text-sm font-medium text-ink transition-[border-color,color] duration-150 ease-form hover:border-form/50 hover:text-form-ink sm:h-9"
            >
              {c.fix.label}
            </Link>
          </p>
        ) : null}
      </div>
    </li>
  );
}

/** "1 fail · 1 to confirm · 2 warnings · 5 pass" (the landing's step 6 uses the same words) */
export function checkTally(checks: CheckView[]): string {
  const n = (k: CheckKind) => checks.filter((c) => c.kind === k).length;
  return [
    n("fail") ? `${n("fail")} fail` : null,
    n("confirm") ? `${n("confirm")} to confirm` : null,
    n("warn") ? `${n("warn")} ${n("warn") === 1 ? "warning" : "warnings"}` : null,
    `${n("pass")} pass`,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** One check in a single line, for the status panel above the form: icon, word, title, its boxes. */
export function CheckLine({ c }: { c: CheckView }) {
  const k = KIND[c.kind];
  const anchorLine = c.lines.length > 0 ? c.lines[0] : undefined;
  return (
    <li className="grid grid-cols-[16px_minmax(0,1fr)] gap-x-3 px-4 py-3 sm:px-5">
      <k.Icon className={cx("mt-0.5 size-4", k.icon)} strokeWidth={1.5} aria-hidden="true" />
      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
        <span className={cx("text-xs font-medium", k.text)}>{k.label}</span>
        <span className="text-ink">{c.title}</span>
        {c.sadBoxes.map((b) => (
          <a
            key={b}
            href={`#${boxAnchor(b, anchorLine)}`}
            className="text-xs text-ink underline decoration-rule-strong hover:decoration-ink"
          >
            Box {b}
          </a>
        ))}
      </p>
    </li>
  );
}

/** The checks run on the draft before filing, failures first. */
export function ValidationList({ checks, titleId }: { checks: CheckView[]; titleId: string }) {
  const passed = checks.filter((c) => c.kind === "pass");
  return (
    <section id={CHECKS_ANCHOR} aria-labelledby={titleId} className="flex scroll-mt-4 flex-col gap-1 print:hidden">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={titleId} className="text-lg display-soft">
          Checks before filing
        </h2>
        <p className="text-sm text-ink-2">{checkTally(checks)}</p>
      </div>
      <ul className="divide-y divide-rule border-y border-rule">
        {checks
          .filter((c) => c.kind !== "pass")
          .map((c) => (
            <CheckRow key={c.id} c={c} />
          ))}
      </ul>
      {passed.length > 0 ? (
        <details className="group">
          <summary className="flex h-11 cursor-pointer list-none items-center gap-3 text-sm text-ink-2 transition-colors duration-150 ease-form hover:text-ink [&::-webkit-details-marker]:hidden">
            <CircleCheck className="size-4 text-ink-3" strokeWidth={1.5} aria-hidden="true" />
            {passed.length} {passed.length === 1 ? "check passes" : "checks pass"}
            <ChevronDown
              className="size-4 transition-transform duration-150 ease-form group-open:rotate-180"
              strokeWidth={1.5}
              aria-hidden="true"
            />
          </summary>
          <ul className="divide-y divide-rule border-t border-rule">
            {passed.map((c) => (
              <CheckRow key={c.id} c={c} />
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
