"use client";

import { ArrowDown, RotateCcw } from "lucide-react";
import { useAnimate, useInView, type AnimationSequence } from "motion/react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { SadCell } from "@/components/sad/SadCell";
import { Stamp } from "@/components/sad/Stamp";
import { cx } from "@/lib/cx";
import { classificationFor, permitName } from "@/lib/declaration";
import { bdt, pct, usd } from "@/lib/format";
import { consignment, lineItems, permits, sadBoxes } from "@/lib/sample-data";
import { boxLabel } from "@/lib/sad-labels";

/*
 * The landing page's one authored moment. The server renders the FINAL state (every box
 * filled, Box 33 settled on 8517.62.30, the BTRC stamp down), so the form reads without
 * JavaScript and for reduced-motion users. A tiny inline script in Hero.tsx sets
 * data-armed on #hero-form before first paint when motion is allowed; the classes below
 * hide the values while armed, and this component takes over on hydration, then plays the
 * fill once the form is in view.
 */

const EASE = [0.22, 1, 0.36, 1] as const;
/** Hidden while the pre-paint script has armed the form (before React takes over). */
const ARMED = "group-data-[armed]/hero:opacity-0!";

const IN = { opacity: [0, 1], y: [4, 0] };
const OUT = { opacity: [1, 0], y: [0, -4] };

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

/** sequenced = the whole value fades in as one; Box 33 sequences its own children instead. */
function Cell({
  box,
  className,
  children,
  extra,
  sequenced = true,
}: {
  box: number;
  className?: string;
  children: ReactNode;
  extra?: ReactNode;
  sequenced?: boolean;
}) {
  const { label: l, labelBn } = boxLabel(box);
  return (
    <SadCell
      box={box}
      label={l}
      labelBn={labelBn}
      state="filled"
      // Hairline form-green rules come from the grid gap; cells drop their own border and corners.
      className={cx("rounded-none! border-transparent! pb-3", className)}
      value={<div className={sequenced ? cx("hv", `hv-${box}`, ARMED) : undefined}>{children}</div>}
    >
      {extra}
    </SadCell>
  );
}

function Sub({ children }: { children: ReactNode }) {
  return <span className="mt-0.5 block text-xs font-normal text-ink-2">{children}</span>;
}

function buildSequence(): AnimationSequence {
  return [
    [".hv-scan", { opacity: [0, 1], scaleX: [0, 1] }, { duration: 0.7, at: 0.1 }],
    [".hv-1", IN, { duration: 0.32, at: 0.6 }],
    [".hv-8", IN, { duration: 0.32, at: 0.82 }],
    [".hv-31", IN, { duration: 0.32, at: 1.04 }],
    // Box 33 weighs the candidates in view, then settles
    [".hv-33-0", IN, { duration: 0.2, at: 1.3 }],
    [".hv-33-0", OUT, { duration: 0.16, at: 1.7 }],
    [".hv-33-1", IN, { duration: 0.2, at: 1.76 }],
    [".hv-33-1", OUT, { duration: 0.16, at: 2.14 }],
    [".hv-33-2", IN, { duration: 0.32, at: 2.2 }],
    [".hv-33-bar", { scaleX: [0, 1] }, { duration: 0.5, at: 2.24 }],
    [".hv-33-desc", IN, { duration: 0.32, at: 2.34 }],
    [".hv-37", IN, { duration: 0.32, at: 2.62 }],
    [".hv-42", IN, { duration: 0.32, at: 2.82 }],
    [".hv-47", IN, { duration: 0.32, at: 3.02 }],
    // the BSW mark lands like a rubber stamp: from above the paper, straightening as it hits
    [".hv-stamp", { opacity: [0, 1], scale: [1.45, 1], rotate: [-7, 0] }, { duration: 0.26, at: 3.6 }],
    [".hv-note", IN, { duration: 0.32, at: 3.84 }],
  ];
}

export function HeroForm() {
  const [scope, animate] = useAnimate<HTMLDivElement>();
  const inView = useInView(scope, { once: true, amount: 0.35 });
  const [motionOk, setMotionOk] = useState(false);
  const [canReplay, setCanReplay] = useState(false);
  const started = useRef(false);
  const timeline = useRef<ReturnType<typeof animate> | null>(null);

  // Take over from the pre-paint script before the browser paints a hydrated frame.
  useLayoutEffect(() => {
    const root = scope.current;
    if (!root) return;
    root.setAttribute("data-live", "");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      root.removeAttribute("data-armed");
      return;
    }
    root.querySelectorAll<HTMLElement>(".hv").forEach((el) => {
      el.style.opacity = "0";
    });
    root.removeAttribute("data-armed");
    // An external system (the media query) decides whether the sequence may play.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMotionOk(true);
  }, [scope]);

  const play = useCallback(() => {
    const root = scope.current;
    if (!root) return;
    timeline.current?.stop();
    setCanReplay(false);
    root.querySelectorAll<HTMLElement>(".hv").forEach((el) => {
      el.style.opacity = "0";
    });
    const t = animate(buildSequence(), { defaultTransition: { ease: EASE } });
    timeline.current = t;
    t.finished.then(() => setCanReplay(true));
  }, [animate, scope]);

  useEffect(() => {
    if (!motionOk || !inView || started.current) return;
    started.current = true;
    play();
  }, [motionOk, inView, play]);

  useEffect(() => () => timeline.current?.stop(), []);

  const cpc = `${consignment.declaration.cpcA} ${consignment.declaration.cpcB}`;
  // The router's 0% VAT rests on an exemption that names only "computer modem" (SRO 127).
  const vatInDoubt = item?.taxes.some((t) => t.type === "VAT" && t.ratePct === 0) ?? false;

  return (
    <div id="hero-form" ref={scope} className="group/hero relative" suppressHydrationWarning>
      {/* The supplier's invoice line, verbatim */}
      <figure className="rounded-card border border-rule bg-card px-4 pt-3 pb-4">
        <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-xs text-ink-2">
          <span>
            Commercial invoice {consignment.invoice.number} · line {line.lineNo}
          </span>
          <span>{consignment.exporter.name}</span>
        </figcaption>
        <div className="mt-3 grid grid-cols-[1fr_auto] gap-x-6 gap-y-2 sm:grid-cols-[1fr_auto_auto]">
          <div className="relative col-span-2 sm:col-span-1">
            <span
              aria-hidden="true"
              className={cx("hv hv-scan absolute -inset-x-1.5 -inset-y-1 origin-left rounded-cell bg-form-tint", ARMED)}
            />
            <p className="relative text-[15px] leading-snug font-medium tracking-[0.01em] text-ink">{line.rawText}</p>
          </div>
          <p className="text-sm text-ink-2">
            {line.quantity.toLocaleString("en-US")} {line.unit} × {usd(line.unitPriceUsd)}
          </p>
          <p className="text-right text-sm font-medium text-ink">{usd(line.lineValueUsd)}</p>
        </div>
      </figure>

      <p className="flex h-10 items-center gap-2 pl-4 text-xs text-ink-2">
        <ArrowDown className="size-4 text-ink-3" strokeWidth={1.5} aria-hidden="true" />
        Read into Bill of Entry item {item?.itemNo ?? 1} of {sadBoxes.items.length}
      </p>

      {/* SAD excerpt: square cells on hairline form-green rules */}
      <section aria-label="Bill of Entry excerpt, item 1" className="bg-card">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-x border-t border-form/30 px-3 py-2 text-xs text-ink-2">
          <span className="font-medium text-ink">Bill of Entry (SAD)</span>
          <span>
            {consignment.customsOffice.name} · office {consignment.customsOffice.code}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-px bg-form/30 p-px sm:grid-cols-12">
          <Cell box={8} className="col-span-2 sm:col-span-8">
            {consignment.importer.name}
            <Sub>BIN {consignment.importer.bin}</Sub>
          </Cell>
          <Cell box={1} className="col-span-2 sm:col-span-4">
            {consignment.declaration.type}
            <Sub>{consignment.declaration.typeMeaning}</Sub>
          </Cell>
          <Cell
            box={31}
            className="col-span-2 sm:col-span-7 sm:row-span-2"
            extra={
              routerPermit ? (
                <div className={cx("hv hv-stamp mt-auto self-start pt-3", ARMED)}>
                  <Stamp tone="stamp" size="lg" text={`${permitName(routerPermit)} missing`} />
                </div>
              ) : null
            }
          >
            {field("31")?.value}
            <Sub>
              {part("Nber of Pkgs")} {part("Pkg Code")} · {part("Marks and numbers")}
            </Sub>
          </Cell>
          <Cell box={33} sequenced={false} className="col-span-2 sm:col-span-5">
            <div className="grid">
              {sequenceOrder.map((c, i) => {
                const isFinal = c === settled;
                return (
                  <div
                    key={c.code}
                    className={cx("hv flex items-center gap-3 [grid-area:1/1]", `hv-33-${i}`, ARMED)}
                    style={isFinal ? undefined : { opacity: 0 }}
                    aria-hidden={isFinal ? undefined : true}
                  >
                    <span className={cx("text-base", isFinal ? "text-ink" : "text-ink-3")}>{c.code}</span>
                    <span aria-hidden="true" className="h-1 w-14 shrink-0 overflow-hidden rounded-full bg-raised">
                      <span
                        className={cx("block h-full origin-left", isFinal ? "hv-33-bar bg-form" : "bg-ink-3")}
                        style={{ width: `${Math.round(c.confidence * 100)}%` }}
                      />
                    </span>
                    <span className="text-xs font-normal text-ink-2">
                      {c.confidence.toFixed(2)}
                      {isFinal && classification ? ` · ${classification.band}` : null}
                    </span>
                  </div>
                );
              })}
            </div>
            <span className={cx("hv hv-33-desc mt-1 block text-xs font-normal text-ink-2", ARMED)}>
              {settled?.description}
            </span>
          </Cell>
          <Cell box={37} className="col-span-1 sm:col-span-2">
            {cpc}
          </Cell>
          <Cell box={42} className="col-span-1 sm:col-span-3">
            {usd(line.cifUsd)}
            <Sub>CIF</Sub>
          </Cell>
          <Cell box={47} className="col-span-2 sm:col-span-12">
            <dl className="grid grid-cols-3 gap-x-4 gap-y-2 pt-1 sm:grid-cols-7">
              {item?.taxes.map((t) => (
                <div key={t.type}>
                  <dt className="text-xs font-normal text-ink-2">
                    {t.type} {pct(t.ratePct)}
                    {t.type === "VAT" && t.ratePct === 0 ? "*" : null}
                  </dt>
                  <dd className={cx(t.amount === 0 ? "font-normal text-ink-2" : "text-ink")}>{bdt(t.amount)}</dd>
                </div>
              ))}
              <div className="col-span-3 border-t border-rule pt-2 sm:col-span-1 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-4">
                <dt className="text-xs font-normal text-ink-2">Total</dt>
                <dd className="text-ink">{item ? bdt(item.taxTotal) : null}</dd>
              </div>
            </dl>
            {vatInDoubt ? (
              <Sub>*VAT 0% as the tariff shows; the import exemption is in doubt and the Duty step flags it</Sub>
            ) : null}
          </Cell>
        </div>
      </section>

      <div className="mt-3 flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className={cx("hv hv-note max-w-[60ch] text-sm text-ink-2", ARMED)}>
          BSW check: {line.quantity.toLocaleString("en-US")} Wi-Fi routers need BTRC prior import permission. None is on
          file, so the Bill of Entry would stall.
        </p>
        {motionOk ? (
          <button
            type="button"
            onClick={play}
            disabled={!canReplay}
            className="inline-flex h-11 items-center gap-1.5 rounded-control px-2.5 sm:h-9 text-sm font-medium text-ink-2 transition-[background-color,color,opacity] duration-150 ease-form hover:bg-raised hover:text-ink disabled:opacity-0"
          >
            <RotateCcw className="size-4" strokeWidth={1.5} aria-hidden="true" />
            Play again
          </button>
        ) : null}
      </div>
    </div>
  );
}
