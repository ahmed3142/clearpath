import { cx } from "@/lib/cx";

type StampProps = {
  text: string;
  /** form = confirmed / ready (green); stamp = the one shipment-stalling block (red) */
  tone: "form" | "stamp";
  /** sm = inside a SAD cell header; md = default; lg = the "Ready to file" mark */
  size?: "sm" | "md" | "lg";
  className?: string;
};

// Size classes live here, not in callers' className: cx() does not merge Tailwind
// classes, so a caller's text-* or padding would fight the defaults on CSS order.
const sizeClass = {
  sm: "px-1.5 py-0 text-xs",
  md: "px-2 py-0.5 text-sm",
  lg: "px-2.5 py-0.5 text-base",
} as const;

/** A rubber-stamp mark for confirmed or blocking states. Static; authored motion lives in the caller. */
export function Stamp({ text, tone, size = "md", className }: StampProps) {
  return (
    <span
      className={cx(
        "inline-flex -rotate-3 items-center rounded-[4px] border-2 leading-tight font-semibold whitespace-nowrap [font-stretch:112%]",
        sizeClass[size],
        tone === "form" ? "border-form text-form" : "border-stamp text-stamp",
        className,
      )}
    >
      {text}
    </span>
  );
}
