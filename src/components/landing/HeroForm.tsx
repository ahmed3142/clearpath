import { ArrowDown } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { withoutSampleMark } from "@/components/app/queue/text";
import { SadCell } from "@/components/sad/SadCell";
import { Stamp } from "@/components/sad/Stamp";
import { cx } from "@/lib/cx";
import { classificationFor, permitName } from "@/lib/declaration";
import { bdt, pct, usd } from "@/lib/format";
import { consignment, lineItems, permits, sadBoxes } from "@/lib/sample-data";
import { boxLabel } from "@/lib/sad-labels";
import { HeroPlay } from "./HeroPlay";

/*
 * The landing page's one authored moment, rendered on the server in its FINAL state (every
 * box filled, Box 33 settled on 8517.62.30, the BTRC stamp down), so it reads without
 * JavaScript and for reduced-motion users. A tiny inline script in Hero.tsx sets data-armed
 * before first paint when motion is allowed; HeroPlay then sets data-run="idle" (values
 * hidden) and data-run="play" once the form is in view. The sequence is plain CSS: the
 * box-in keyframes from globals.css with per-element delays, and transitions for the scan,
 * the confidence bar and the stamp.
 */

/** Hidden while armed (before hydration) and while idle (hydrated, waiting to play). */
const HIDDEN = "group-data-[armed]/hero:opacity-0! group-data-[run=idle]/hero:opacity-0";
/** Fades and lifts in (box-in, 320ms) at the delay given in style. */
const FADE = cx(HIDDEN, "group-data-[run=play]/hero:animate-box-in");
const at = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms` });

const line = lineItems[0];
const classification = classificationFor(line.lineNo);
const item = sadBoxes.items.find((i) => i.lineNo === line.lineNo);
const field = (box: string) => item?.boxes.find((b) => b.box === box);
const pkgParts = field("31")?.parts ?? [];
const part = (label: string) => pkgParts.find((p) => p.label === label)?.value ?? "";
const routerPermit = permits.find((p) => p.lines.includes(line.lineNo) && p.status === "missing" && p.confidence === "required");

/** Box 33 weighs rank 2 (8517.62.50), then rank 3 (8517.62.90), then settles on rank 1 (8517.62.30). */
const CONSIDER_ORDER = [2, 3, 1] as const;
const candidates = classification?.candidates ?? [];
const sequenceOrder = CONSIDER_ORDER.flatMap((rank) => candidates.filter((c) => c.rank === rank));
const settled = sequenceOrder[sequenceOrder.length - 1];

/** Candidates Box 33 weighs and drops: in for ~0.4 s, then out (box-in played in reverse). */
const WEIGH = [
  "group-data-[run=play]/hero:[animation:box-in_200ms_var(--ease-form)_1300ms_both,box-in_160ms_var(--ease-form)_1700ms_reverse_forwards]",
  "group-data-[run=play]/hero:[animation:box-in_200ms_var(--ease-form)_1760ms_both,box-in_160ms_var(--ease-form)_2140ms_reverse_forwards]",
];

/** fill = the whole value fades in as one at that delay; Box 33 sequences its own children. */
function Cell({
  box,
  className,
  children,
  extra,
  fill,
}: {
  box: number;
  className?: string;
  children: ReactNode;
  extra?: ReactNode;
  fill?: number;
}) {
  const { label: l, labelBn } = boxLabel(box);
  return (
    <SadCell
      box={box}
      label={l}
      labelBn={labelBn}
      state="filled"
      // Hairline form-blue rules come from the grid gap; cells drop their own border and corners.
      className={cx("rounded-none! border-transparent! px-4! pt-3! pb-4!", className)}
      value={
        <div className={cx("lg:text-base", fill !== undefined && FADE)} style={fill !== undefined ? at(fill) : undefined}>
          {children}
        </div>
      }
    >
      {extra}
    </SadCell>
  );
}

function Sub({ children }: { children: ReactNode }) {
  return <span className="mt-0.5 block text-xs font-normal text-ink-2 lg:text-sm">{children}</span>;
}

export function HeroForm() {
  const cpc = `${consignment.declaration.cpcA} ${consignment.declaration.cpcB}`;
  // The router's 0% VAT rests on an exemption that names only "computer modem" (SRO 127).
  const vatInDoubt = item?.taxes.some((t) => t.type === "VAT" && t.ratePct === 0) ?? false;

  return (
    <div id="hero-form" className="group/hero relative" suppressHydrationWarning>
      {/* The supplier's invoice line, verbatim */}
      <figure className="rounded-card border border-rule bg-card px-4 pt-3 pb-4 lg:px-5">
        <figcaption className="text-xs text-ink-2 lg:text-sm">
          Invoice {consignment.invoice.number} · line {line.lineNo}
        </figcaption>
        <div className="mt-3 grid grid-cols-[1fr_auto] gap-x-6 gap-y-2 sm:grid-cols-[1fr_auto_auto]">
          <div className="relative col-span-2 sm:col-span-1">
            <span
              aria-hidden="true"
              className={cx(
                "absolute -inset-x-1.5 -inset-y-1 origin-left rounded-cell bg-form-tint",
                HIDDEN,
                "group-data-[run=idle]/hero:scale-x-0",
                "group-data-[run=play]/hero:scale-x-100 group-data-[run=play]/hero:opacity-100 group-data-[run=play]/hero:transition-[opacity,scale] group-data-[run=play]/hero:delay-100 group-data-[run=play]/hero:duration-700 group-data-[run=play]/hero:ease-form",
              )}
            />
            <p className="relative text-sm leading-snug font-medium tracking-[0.01em] text-ink lg:text-base">{line.rawText}</p>
          </div>
          <p className="text-sm text-ink-2">
            {line.quantity.toLocaleString("en-US")} {line.unit} × {usd(line.unitPriceUsd)}
          </p>
          <p className="text-right text-sm font-medium text-ink">{usd(line.lineValueUsd)}</p>
        </div>
      </figure>

      <p className="flex h-10 items-center gap-2 pl-4 text-xs text-ink-2 lg:h-12 lg:text-sm">
        <ArrowDown className="size-4 text-ink-3" strokeWidth={1.5} aria-hidden="true" />
        Item {item?.itemNo ?? 1} of {sadBoxes.items.length}
      </p>

      {/* SAD excerpt: square cells on hairline form-blue rules */}
      <section aria-label="Bill of Entry excerpt, item 1" className="bg-card">
        <div className="border-x border-t border-form/30 px-4 py-2 text-xs font-medium text-ink lg:text-sm">
          Bill of Entry (SAD) · {consignment.customsOffice.name}
        </div>
        <div className="grid grid-cols-2 gap-px bg-form/30 p-px sm:grid-cols-12">
          <Cell box={8} fill={820} className="col-span-2 sm:col-span-8">
            {withoutSampleMark(consignment.importer.name)}
            <Sub>BIN {consignment.importer.bin}</Sub>
          </Cell>
          <Cell box={1} fill={600} className="col-span-2 sm:col-span-4">
            {consignment.declaration.type}
          </Cell>
          <Cell
            box={31}
            fill={1040}
            className="col-span-2 sm:col-span-5 sm:row-span-2"
            extra={
              routerPermit ? (
                <div
                  className={cx(
                    "mt-auto self-start pt-3",
                    HIDDEN,
                    "group-data-[run=idle]/hero:scale-[1.45] group-data-[run=idle]/hero:-rotate-[7deg]",
                    "group-data-[run=play]/hero:scale-100 group-data-[run=play]/hero:rotate-0 group-data-[run=play]/hero:opacity-100 group-data-[run=play]/hero:transition-[opacity,scale,rotate] group-data-[run=play]/hero:delay-[3600ms] group-data-[run=play]/hero:duration-[260ms] group-data-[run=play]/hero:ease-form",
                  )}
                >
                  <Stamp tone="stamp" size="lg" text={`${permitName(routerPermit)} missing`} />
                </div>
              ) : null
            }
          >
            {field("31")?.value}
            <Sub>
              {part("Nber of Pkgs")} {part("Pkg Code")}
            </Sub>
          </Cell>
          <Cell box={33} className="col-span-2 sm:col-span-7">
            <div className="grid">
              {sequenceOrder.map((c, i) => {
                const isFinal = c === settled;
                return (
                  <div
                    key={c.code}
                    className={cx("flex items-center gap-3 [grid-area:1/1]", isFinal ? FADE : cx(HIDDEN, WEIGH[i]))}
                    style={isFinal ? at(2200) : { opacity: 0 }}
                    aria-hidden={isFinal ? undefined : true}
                  >
                    <span className={cx("text-base lg:text-lg", isFinal ? "text-ink" : "text-ink-3")}>{c.code}</span>
                    <span aria-hidden="true" className="h-1 w-14 shrink-0 overflow-hidden rounded-full bg-raised">
                      <span
                        className={cx(
                          "block h-full origin-left",
                          isFinal
                            ? "bg-form group-data-[run=idle]/hero:scale-x-0 group-data-[run=play]/hero:scale-x-100 group-data-[run=play]/hero:transition-[scale] group-data-[run=play]/hero:delay-[2240ms] group-data-[run=play]/hero:duration-500 group-data-[run=play]/hero:ease-form"
                            : "bg-ink-3",
                        )}
                        style={{ width: `${Math.round(c.confidence * 100)}%` }}
                      />
                    </span>
                    <span className="text-xs font-normal text-ink-2 lg:text-sm">
                      {c.confidence.toFixed(2)}
                      {isFinal && classification ? ` · ${classification.band}` : null}
                    </span>
                  </div>
                );
              })}
            </div>
          </Cell>
          <Cell box={37} fill={2620} className="col-span-1 sm:col-span-3">
            {cpc}
          </Cell>
          <Cell box={42} fill={2820} className="col-span-1 sm:col-span-4">
            {usd(line.cifUsd)}
          </Cell>
          <Cell box={47} fill={3020} className="col-span-2 sm:col-span-12">
            <dl className="grid grid-cols-3 gap-x-4 gap-y-2 pt-1 sm:grid-cols-[repeat(6,minmax(0,1fr))_auto]">
              {item?.taxes.map((t) => (
                <div key={t.type}>
                  <dt className="text-xs font-normal text-ink-2 lg:text-sm">
                    {t.type} {pct(t.ratePct)}
                    {t.type === "VAT" && t.ratePct === 0 ? "*" : null}
                  </dt>
                  <dd className={cx("whitespace-nowrap", t.amount === 0 ? "font-normal text-ink-2" : "text-ink")}>{bdt(t.amount)}</dd>
                </div>
              ))}
              <div className="col-span-3 border-t border-rule pt-2 sm:col-span-1 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-4">
                <dt className="text-xs font-normal text-ink-2 lg:text-sm">Total</dt>
                <dd className="whitespace-nowrap text-ink">{item ? bdt(item.taxTotal) : null}</dd>
              </div>
            </dl>
            {vatInDoubt ? <Sub>*VAT exemption in doubt</Sub> : null}
          </Cell>
        </div>
      </section>

      <div className="mt-2 flex min-h-11 items-center justify-end">
        <HeroPlay />
      </div>
    </div>
  );
}
