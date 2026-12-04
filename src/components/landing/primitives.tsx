import { Fragment, type ReactNode } from "react";
import { cx } from "@/lib/cx";
import { sourceNumber } from "./sources";

/** Page width for every landing section: one measure, one gutter. */
export function Container({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("mx-auto w-full max-w-[1376px] px-5 md:px-8 lg:px-12", className)}>{children}</div>;
}

/** Section heading plus an optional lead. More space above (section padding) than below (mt-10/12). */
export function SectionHeading({
  id,
  title,
  lead,
  className,
}: {
  id: string;
  title: ReactNode;
  lead?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("max-w-[64ch]", className)}>
      <h2
        id={id}
        className="text-[28px] leading-[1.12] font-medium tracking-[-0.02em] text-ink [font-stretch:116%] md:text-[40px]"
      >
        {title}
      </h2>
      {lead ? <p className="mt-4 text-base text-ink-2 md:text-lg">{lead}</p> : null}
    </div>
  );
}

/**
 * Superscript link to one or more numbered sources in the footer. Several read "4,5", never
 * "45". At least 11px, with a 24px hit area drawn by a pseudo-element so the line spacing
 * does not change.
 */
export function Cite({ id }: { id: string | readonly string[] }) {
  const numbers = (typeof id === "string" ? [id] : id).map((x) => sourceNumber(x));
  return (
    <sup className="text-[max(11px,0.7em)] leading-none font-medium">
      {numbers.map((n, i) => (
        <Fragment key={n}>
          {i > 0 ? <span className="text-ink-2">,</span> : null}
          <a
            href={`#source-${n}`}
            aria-label={`Source ${n}`}
            className="relative rounded-cell px-px text-ink-2 no-underline transition-colors duration-150 ease-form after:absolute after:-inset-x-2 after:-inset-y-2 hover:text-ink hover:underline"
          >
            {n}
          </a>
        </Fragment>
      ))}
    </sup>
  );
}

/**
 * Opens a landing section with a form rule across the content width, so consecutive
 * sections on the paper ground read as bands of one form instead of separate slides.
 */
export function FormRule({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("border-t border-rule pt-16 md:pt-20", className)}>{children}</div>;
}
