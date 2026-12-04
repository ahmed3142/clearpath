import type { ReactNode } from "react";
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

/** Superscript link to a numbered source in the footer. */
export function Cite({ id }: { id: string }) {
  const n = sourceNumber(id);
  return (
    <sup className="text-[0.62em] leading-none font-medium">
      <a
        href={`#source-${n}`}
        aria-label={`Source ${n}`}
        className="rounded-[2px] px-px text-ink-2 no-underline transition-colors duration-150 ease-form hover:text-ink hover:underline"
      >
        {n}
      </a>
    </sup>
  );
}
