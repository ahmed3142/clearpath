import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";
import { cx } from "@/lib/cx";

type Variant = "primary" | "secondary" | "quiet";
type Size = "md" | "lg";

const base =
  "inline-flex select-none items-center justify-center gap-2 rounded-control font-medium whitespace-nowrap transition-[background-color,border-color,color,scale] duration-150 ease-form active:scale-[0.98] disabled:cursor-not-allowed disabled:active:scale-100 disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:stroke-[1.5]";

const variants: Record<Variant, string> = {
  primary: "bg-ink text-white hover:bg-ink/85",
  secondary: "border border-rule-strong bg-card text-ink hover:border-form/50 hover:text-form-ink",
  quiet: "text-ink-2 hover:bg-raised hover:text-ink",
};

const sizes: Record<Size, string> = {
  // 44px tap targets on phones; the desk-density 36px from sm up.
  md: "h-11 px-3.5 text-sm sm:h-9",
  lg: "h-12 px-5 text-base",
};

type CommonProps = {
  variant?: Variant;
  size?: Size;
  className?: string;
  children: ReactNode;
};

type ButtonAsLink = CommonProps & { href: string; external?: boolean; transitionTypes?: string[] };
type ButtonAsButton = CommonProps & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children"> & { href?: undefined; ref?: Ref<HTMLButtonElement> };

export type ButtonProps = ButtonAsLink | ButtonAsButton;

/** Primary, secondary and quiet actions. Pass href to render a link. */
export function Button(props: ButtonProps) {
  if (props.href !== undefined) {
    const { variant = "primary", size = "md", className, children, href, external, transitionTypes } = props;
    const classes = cx(base, variants[variant], sizes[size], className);
    if (external) {
      return (
        <a href={href} className={classes} target="_blank" rel="noreferrer">
          {children}
        </a>
      );
    }
    return (
      <Link href={href} className={classes} transitionTypes={transitionTypes}>
        {children}
      </Link>
    );
  }

  const { variant = "primary", size = "md", className, children, type = "button", ...rest } = props;
  return (
    <button type={type} className={cx(base, variants[variant], sizes[size], className)} {...rest}>
      {children}
    </button>
  );
}
