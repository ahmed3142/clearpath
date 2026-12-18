"use client";

import { useId, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/lib/cx";
import { useDemo } from "@/lib/demo-store";
import { STEPS } from "@/lib/steps";

/** "Delete this declaration" with its confirmation. Rendered only for an uploaded invoice. */
export function DeleteDeclaration({ className, iconOnlyOnPhones }: { className: string; iconOnlyOnPhones?: boolean }) {
  const { declaration, reset } = useDemo();
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const dialog = useRef<HTMLDialogElement>(null);
  const keepRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const textId = useId();

  function open() {
    dialog.current?.showModal();
    // Not the first button: a second press of Enter must not delete.
    keepRef.current?.focus();
  }

  function remove() {
    dialog.current?.close();
    reset();
    if (pathname.replace(/\/$/, "") !== STEPS[0].href.replace(/\/$/, "")) router.push(STEPS[0].href);
    // This button goes with the declaration; on the Upload step no step change moves the focus.
    else {
      const h1 = document.querySelector<HTMLElement>("main h1");
      h1?.setAttribute("tabindex", "-1");
      h1?.focus();
    }
  }

  return (
    <>
      <button type="button" onClick={open} className={className}>
        <Trash2 className="size-4" strokeWidth={1.5} aria-hidden="true" />
        <span className={cx(iconOnlyOnPhones && "sr-only sm:not-sr-only")}>Delete this declaration</span>
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        aria-describedby={textId}
        className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-panel border border-rule bg-card p-5 text-ink whitespace-normal backdrop:bg-ink/40 sm:p-6"
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        <h2 id={titleId} className="text-lg display-soft">
          Delete this declaration?
        </h2>
        <p id={textId} className="mt-2 text-sm text-ink-2">
          {declaration.id} is removed from this browser tab, with your corrections, shipment details, HS codes and permit
          marks. This cannot be undone.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button onClick={remove}>Delete</Button>
          <Button ref={keepRef} variant="secondary" onClick={() => dialog.current?.close()}>
            Keep it
          </Button>
        </div>
      </dialog>
    </>
  );
}
