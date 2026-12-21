"use client";

import { useCallback, useId, useRef, useState, type PointerEvent } from "react";
import { bdt, pct } from "@/lib/format";
import { cx } from "@/lib/cx";
import type { DutyResult } from "@/lib/sample-data";
import { TAXES, type DutyRow } from "./duty-rows";

const LAKH = 100_000;
/** The axis step, unless it would leave the bars tiny or the labels crowded. */
const TICK_STEP = 10 * LAKH;
const MAX_TICKS = 6;

/** 10 lakh for a consignment like the sample's; the nearest 1, 2 or 5 x 10^n for others. */
export function tickStep(max: number): number {
  const ticks = max / TICK_STEP;
  if (ticks > 1.5 && ticks <= MAX_TICKS) return TICK_STEP;
  const rough = Math.max(max, 1) / 4;
  const size = 10 ** Math.floor(Math.log10(rough));
  return [1, 2, 5, 10].map((n) => n * size).find((s) => s >= rough) ?? 10 * size;
}
/** Room kept right of the plot for the end label ("+৳11,28,489", the line's total tax). */
const END_LABEL_REM = 6.25;
/** Width of the line-name column in the side-by-side layout; keep in step with the row grid class. */
const LABEL_COL_REM = 10;

type Segment = { key: string; label: string; name: string; value: number; rate?: number; tax: boolean };

function segmentsFor(r: DutyResult): Segment[] {
  const segs: Segment[] = [{ key: "av", label: "Assessable value", name: "Assessable value", value: r.avBdt, tax: false }];
  for (const t of TAXES) {
    if (r[t.key] > 0) segs.push({ key: t.key, label: t.label, name: t.name, value: r[t.key], rate: r.rates[t.key], tax: true });
  }
  return segs;
}

function tickLabel(v: number): string {
  if (v === 0) return "0";
  return v < LAKH ? bdt(v) : `৳${Math.round((v / LAKH) * 100) / 100} lakh`;
}

type Tip = { x: number; y: number; value: string; name: string };

/**
 * The duty step's one visual: per line, its assessable value then the taxes stacked on it,
 * on one taka scale. One line (the selected one, by default the largest tax) wears the
 * accent; the rest stay neutral. The table below is the source of truth for every figure.
 */
export function TaxStackChart({
  rows,
  selected,
  onSelect,
}: {
  rows: DutyRow[];
  selected: number;
  onSelect(lineNo: number): void;
}) {
  const name = useId();
  const plotRef = useRef<HTMLDivElement>(null);
  const [trackPx, setTrackPx] = useState(0);
  const [tip, setTip] = useState<Tip | null>(null);

  // Measure one track so a segment label is drawn only where it fits.
  const observer = useRef<ResizeObserver | null>(null);
  const measureRef = useCallback((el: HTMLSpanElement | null) => {
    observer.current?.disconnect();
    if (!el) return;
    observer.current = new ResizeObserver(([entry]) => setTrackPx(entry.contentRect.width));
    observer.current.observe(el);
  }, []);

  const max = Math.max(...rows.map((r) => r.result?.avPlusTax ?? 0));
  const firstTaxed = rows.findIndex((r) => r.result);
  const step = tickStep(max);
  const domain = Math.max(step, Math.ceil(max / step) * step);
  const ticks = Array.from({ length: Math.round(domain / step) + 1 }, (_, i) => i * step);
  const x = (v: number) => (v / domain) * 100;

  function showTip(e: PointerEvent<HTMLSpanElement>, seg: Segment) {
    const plot = plotRef.current?.getBoundingClientRect();
    const mark = e.currentTarget.getBoundingClientRect();
    if (!plot) return;
    const left = Math.min(Math.max(e.clientX - plot.left, 72), plot.width - 72);
    setTip({
      x: left,
      y: mark.top - plot.top,
      value: bdt(seg.value),
      name: seg.rate !== undefined ? `${seg.name} at ${pct(seg.rate)}` : seg.name,
    });
  }

  const sel = rows.find((r) => r.line.lineNo === selected) ?? rows[0];

  return (
    <div className="@container">
      <ul className="mb-4 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-2">
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="h-2.5 w-3.5 rounded-[2px] bg-rule-strong" />
          Assessable value
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="h-2.5 w-3.5 rounded-[2px] bg-ink-3/60" />
          Taxes
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="h-2.5 w-3.5 rounded-[2px] bg-form" />
          Selected
        </li>
      </ul>

      <div ref={plotRef} className="relative" onPointerLeave={() => setTip(null)}>
        {/* Gridlines, behind the bars, across the plot column (side-by-side layout only). */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 hidden @lg:block"
          style={{ left: `calc(${LABEL_COL_REM}rem + 1rem + 0.5rem)`, right: `calc(${END_LABEL_REM}rem + 0.5rem)` }}
        >
          {ticks.map((t) => (
            <span
              key={t}
              className={cx("absolute inset-y-0 w-px", t === 0 ? "bg-rule-strong" : "bg-rule")}
              style={{ left: `${x(t)}%` }}
            />
          ))}
        </div>

        <fieldset>
          <legend className="sr-only">Select a line</legend>
          <div className="grid gap-1">
            {rows.map((row, i) => {
              const isSel = row.line.lineNo === sel.line.lineNo;
              const r = row.result;
              const segs = r ? segmentsFor(r) : [];
              let cum = 0;
              return (
                <label
                  key={row.line.lineNo}
                  className={cx(
                    "grid cursor-pointer grid-cols-1 gap-x-4 gap-y-1.5 rounded-[4px] px-2 py-2 transition-colors duration-150 ease-form @lg:grid-cols-[10rem_minmax(0,1fr)] @lg:items-center",
                    "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-form has-[:focus-visible]:outline-solid",
                    isSel ? "bg-form-tint/50" : "hover:bg-raised/60",
                  )}
                >
                  <input
                    type="radio"
                    name={name}
                    className="sr-only"
                    checked={isSel}
                    onChange={() => onSelect(row.line.lineNo)}
                    aria-label={`Line ${row.line.lineNo}, ${row.line.shortName}: ${
                      r ? `assessable value ${bdt(r.avBdt)}, taxes ${bdt(r.totalTax)}` : "no tax worked out"
                    }`}
                  />
                  <span className="min-w-0 leading-tight @lg:col-start-1 @lg:row-start-1" aria-hidden="true">
                    <span className={cx("block truncate text-sm", isSel ? "font-medium text-ink" : "text-ink-2")}>
                      {row.line.shortName}
                    </span>
                    <span className="mt-0.5 block text-xs text-ink-2 tabular-nums">
                      {r ? `TTI ${pct(r.ttiPct)}` : (row.hsCode ?? "No HS code")}
                      {r && !row.confirmed ? <span className="text-carbon-ink"> · provisional</span> : null}
                    </span>
                  </span>
                  {r ? (
                    <span
                      className="relative block @lg:col-start-2 @lg:row-start-1"
                      style={{ paddingRight: `${END_LABEL_REM}rem` }}
                      aria-hidden="true"
                    >
                      <span ref={i === firstTaxed ? measureRef : undefined} className="relative block h-6">
                        {segs.map((s, si) => {
                          const left = x(cum);
                          const w = x(s.value);
                          cum += s.value;
                          const last = si === segs.length - 1;
                          const px = (w / 100) * trackPx;
                          const fits = isSel && trackPx > 0 && px >= s.label.length * 7.5 + 12;
                          return (
                            <span
                              key={s.key}
                              onPointerEnter={(e) => showTip(e, s)}
                              onPointerMove={(e) => showTip(e, s)}
                              className={cx(
                                "absolute inset-y-0 flex items-center overflow-visible transition-opacity duration-150 ease-form hover:opacity-80",
                                last && "rounded-r-[4px]",
                                s.tax ? (isSel ? "bg-form" : "bg-ink-3/60") : isSel ? "bg-form/25" : "bg-rule-strong",
                              )}
                              style={{ left: `${left}%`, width: last ? `${w}%` : `calc(${w}% - 2px)` }}
                            >
                              {fits ? (
                                <span
                                  className={cx(
                                    "pl-1.5 text-xs leading-none font-medium whitespace-nowrap",
                                    s.tax ? "text-white" : "text-form-ink",
                                  )}
                                >
                                  {s.label}
                                </span>
                              ) : null}
                            </span>
                          );
                        })}
                        <span
                          className={cx(
                            "absolute top-1/2 -translate-y-1/2 pl-2 text-sm whitespace-nowrap tabular-nums",
                            isSel ? "font-medium text-ink" : "text-ink-2",
                          )}
                          style={{ left: `${x(r.avPlusTax)}%` }}
                        >
                          +{bdt(r.totalTax)}
                        </span>
                      </span>
                    </span>
                  ) : (
                    <span className="bg-card text-sm text-ink-2 @lg:col-start-2 @lg:row-start-1" aria-hidden="true">
                      No tax worked out
                    </span>
                  )}
                </label>
              );
            })}
          </div>
        </fieldset>

        {/* Axis: taka, in lakh. */}
        <div aria-hidden="true" className="mt-1.5 grid grid-cols-1 gap-x-4 px-2 @lg:grid-cols-[10rem_minmax(0,1fr)]">
          <span className="hidden @lg:block" />
          <span className="relative block h-4" style={{ marginRight: `${END_LABEL_REM}rem` }}>
            {ticks.map((t, i) => (
              <span
                key={t}
                className={cx(
                  "absolute top-0 text-xs whitespace-nowrap text-ink-2",
                  i === 0 ? "" : "-translate-x-1/2",
                )}
                style={{ left: `${x(t)}%` }}
              >
                {tickLabel(t)}
              </span>
            ))}
          </span>
        </div>

        {tip ? (
          <div
            role="presentation"
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-[6px] border border-rule bg-card px-2.5 py-1.5 shadow-[0_2px_8px_rgb(23_32_51/0.12)]"
            style={{ left: tip.x, top: tip.y - 6 }}
          >
            <span className="block text-sm font-medium whitespace-nowrap text-ink tabular-nums">{tip.value}</span>
            <span className="block text-xs whitespace-nowrap text-ink-2">{tip.name}</span>
          </div>
        ) : null}
      </div>

      <p className="mt-4 text-sm text-ink-2 tabular-nums" aria-live="polite">
        <span className="font-medium text-ink">{sel.line.shortName}</span>
        {sel.hsCode ? `, ${sel.hsCode}` : ""}:{" "}
        {sel.result ? (
          <>
            value {bdt(sel.result.avBdt)} · taxes <span className="font-medium text-ink">{bdt(sel.result.totalTax)}</span>
          </>
        ) : (
          "no tax worked out"
        )}
      </p>
    </div>
  );
}
