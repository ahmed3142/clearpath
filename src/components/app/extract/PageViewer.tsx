"use client";

import Image from "next/image";
import type { Ref } from "react";
import { cx } from "@/lib/cx";
import type { BBox, SourceRef } from "@/lib/sample-data";
import type { Uploaded, UploadedLine } from "@/lib/uploaded";
import { lineName, type UploadedDeclaration } from "@/lib/current-declaration";

/** The region of a page that holds all of a line's values. */
export function lineRegion(line: UploadedLine, page: number): BBox | undefined {
  const boxes = Object.values(line.cells).flatMap((c) => (c.source?.page === page ? [c.source.bbox] : []));
  if (boxes.length === 0) return undefined;
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return {
    x,
    y,
    w: Math.max(...boxes.map((b) => b.x + b.w)) - x,
    h: Math.max(...boxes.map((b) => b.y + b.h)) - y,
  };
}

/** A box on the page, with a little room around the print. */
function place({ x, y, w, h }: BBox, room: number) {
  return { left: `${x - room}%`, top: `${y - room}%`, width: `${w + 2 * room}%`, height: `${h + 2 * room}%` };
}

export const ACTIVE_ID = "page-active-value";

type Props = {
  declaration: UploadedDeclaration;
  images: Readonly<Record<number, string>>;
  selected: number | null;
  /** Where the value being edited is printed. */
  active: SourceRef | null;
  onSelect(lineNo: number): void;
  ref?: Ref<HTMLDivElement>;
};

/** The invoice's pages as pictures, each line's region a button, the value in hand outlined. */
export function PageViewer({ declaration, images, selected, active, onSelect, ref }: Props) {
  const { upload } = declaration;
  return (
    <div
      ref={ref}
      tabIndex={0}
      role="region"
      aria-label="The invoice's pages, scroll"
      className="overflow-auto rounded-card bg-raised p-1.5 sm:p-2.5 @min-[560px]:max-h-[min(46dvh,640px)] @min-[860px]:max-h-[calc(100dvh-128px)]"
    >
      <div className="flex flex-col gap-2 max-sm:min-w-[640px]">
        {upload.pages.map((p) => (
          <div key={p.page} className="relative bg-card">
            <Image
              src={images[p.page]}
              width={p.width}
              height={p.height}
              unoptimized
              alt={`Page ${p.page} of ${upload.fileName}`}
              className="block h-auto w-full"
            />
            {upload.lines.map((line) => {
              const region = lineRegion(line, p.page);
              if (!region) return null;
              return (
                <button
                  key={line.lineNo}
                  id={`page-line-${line.lineNo}`}
                  type="button"
                  aria-pressed={selected === line.lineNo}
                  aria-label={`Line ${line.lineNo}, ${lineName(declaration, line.lineNo)}: show its values`}
                  onClick={() => onSelect(line.lineNo)}
                  className={cx(
                    "absolute rounded-cell border transition-colors duration-150 ease-form",
                    selected === line.lineNo
                      ? "border-form bg-form/10"
                      : "border-form/30 hover:border-form/60 hover:bg-form/5",
                  )}
                  style={place(region, 0.4)}
                />
              );
            })}
            {active?.page === p.page ? (
              <span
                id={ACTIVE_ID}
                aria-hidden="true"
                className="pointer-events-none absolute rounded-cell border-2 border-form bg-form/15"
                style={place(active.bbox, 0.35)}
              />
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Whether every page's picture is still in memory. It is not after a reload. */
export const hasPictures = (u: Uploaded, images: Readonly<Record<number, string>>): boolean =>
  u.pages.length > 0 && u.pages.every((p) => images[p.page] !== undefined);
