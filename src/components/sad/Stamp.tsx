import { cx } from "@/lib/cx";

type StampProps = {
  text: string;
  /** form = confirmed / ready (green); stamp = the one shipment-stalling block (red) */
  tone: "form" | "stamp";
  className?: string;
};

/** A rubber-stamp mark for confirmed or blocking states. Static; authored motion lives in the caller. */
export function Stamp({ text, tone, className }: StampProps) {
  return (
    <span
      className={cx(
        "inline-flex -rotate-3 items-center rounded-[4px] border-2 px-2 py-0.5 text-sm leading-tight font-semibold whitespace-nowrap [font-stretch:112%]",
        tone === "form" ? "border-form text-form" : "border-stamp text-stamp",
        className,
      )}
    >
      {text}
    </span>
  );
}
