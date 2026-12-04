"use client";

import { ArrowRight, Menu, X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { Wordmark } from "@/components/brand/Wordmark";
import { Button } from "@/components/ui/Button";
import { cx } from "@/lib/cx";

const LINKS = [
  { href: "#how", label: "How it works" },
  { href: "#pricing", label: "Pricing" },
  { href: "#impact", label: "Impact" },
];

const linkClass =
  "inline-flex h-9 items-center rounded-control px-3 text-sm font-medium text-ink-2 transition-colors duration-150 ease-form hover:bg-raised hover:text-ink";

/** Landing nav: wordmark, three in-page links, the demo button. Links fold into a menu below md. */
export function Nav() {
  const [open, setOpen] = useState(false);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="sticky top-0 z-40 border-b border-rule bg-paper">
      <div className="mx-auto flex h-14 w-full max-w-[1376px] items-center gap-6 px-5 md:px-8 lg:px-12">
        <Wordmark />
        <nav aria-label="Page sections" className="hidden md:block">
          <ul className="flex items-center gap-1">
            {LINKS.map((l) => (
              <li key={l.href}>
                <a href={l.href} className={linkClass}>
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Button href="/app/declaration/upload/">
            Open demo
            <ArrowRight aria-hidden="true" />
          </Button>
          <button
            type="button"
            className="inline-flex size-11 items-center justify-center rounded-control text-ink-2 transition-colors duration-150 ease-form hover:bg-raised hover:text-ink md:hidden"
            aria-expanded={open}
            aria-controls={menuId}
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? (
              <X className="size-[18px]" strokeWidth={1.5} aria-hidden="true" />
            ) : (
              <Menu className="size-[18px]" strokeWidth={1.5} aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
      <nav
        id={menuId}
        aria-label="Page sections"
        className={cx("border-t border-rule md:hidden", open ? "block" : "hidden")}
      >
        <ul className="mx-auto grid max-w-[1376px] px-5 py-2">
          {LINKS.map((l) => (
            <li key={l.href}>
              <a
                href={l.href}
                onClick={() => setOpen(false)}
                className="flex h-11 items-center rounded-control px-2 text-base font-medium text-ink-2 transition-colors duration-150 ease-form hover:bg-raised hover:text-ink"
              >
                {l.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
