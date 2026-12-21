import { Fragment, type ReactNode } from "react";
import { cx } from "@/lib/cx";
import { sourceNumber } from "./sources";

/** Page width for every landing section: one measure, one gutter. */
export function Container({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("mx-auto w-full max-w-[1376px] px-5 md:px-8 lg:px-12", className)}>{children}</div>;
}

/**
 * One landing band: a hairline on top and the same vertical rhythm for every section
 * (64px on phones, 96px from md), so the page reads as bands of one form.
 */
export function Section({
  id,
  labelledBy,
  children,
  className,
}: {
  id?: string;
  labelledBy: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section id={id} aria-labelledby={labelledBy} className={cx("scroll-mt-14 border-t border-rule py-16 md:py-24", className)}>
      <Container>{children}</Container>
    </section>
  );
}

/** Section header: a display headline and at most one short line under it. */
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
    <div className={className}>
      <h2 id={id} className="display max-w-[24ch] text-4xl leading-[1.08] text-ink md:text-5xl">
        {title}
      </h2>
      {lead ? <p className="mt-4 max-w-[56ch] text-lg text-ink-2">{lead}</p> : null}
    </div>
  );
}

/** Space between a section header and its visual. */
export const BODY_GAP = "mt-10 md:mt-14";

/**
 * Superscript link to one or more numbered sources in the footer. Several read "4,5", never
 * "45". Set in text-xs, with a 24px hit area drawn by a pseudo-element so the line spacing
 * does not change.
 */
export function Cite({ id }: { id: string | readonly string[] }) {
  const numbers = (typeof id === "string" ? [id] : id).map((x) => sourceNumber(x));
  return (
    <sup className="text-xs leading-none font-medium">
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
