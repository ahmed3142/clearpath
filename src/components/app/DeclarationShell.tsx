"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { ArrowRight, FileUp } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { appMode } from "@/lib/app-mode";
import { useDemo } from "@/lib/demo-store";
import { STEPS } from "@/lib/steps";
import { cx } from "@/lib/cx";
import { DeclarationLine } from "./DeclarationLine";
import { DeclarationRail } from "./DeclarationRail";
import { RailDrawer } from "./RailDrawer";
import { StepNav } from "./StepNav";
import { StepTitle } from "./queue/text";

const norm = (p: string) => p.replace(/\/+$/, "");

/** A later step before any invoice: say what is missing and where to start. */
function NoInvoiceYet({ path }: { path: string }) {
  const step = STEPS.find((s) => norm(s.href) === path);
  return (
    <div className="flex flex-col gap-10">
      {step ? <StepTitle label={step.label} labelBn={step.labelBn} /> : null}
      <div className="flex flex-col items-center gap-4 rounded-card border border-dashed border-rule-strong px-6 py-16 text-center">
        <FileUp className="size-8 text-ink-3" strokeWidth={1.5} aria-hidden="true" />
        <div>
          <p className="text-lg display-soft">No invoice yet</p>
          <p className="mt-1 text-ink-2">Upload a commercial invoice to start</p>
        </div>
        <Button href={STEPS[0].href} size="lg">
          Upload invoice
          <ArrowRight aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

/** Which declaration · the six steps · step content beside the Bill of Entry draft (from lg; a drawer below). */
export function DeclarationShell({ children }: { children: ReactNode }) {
  const { declaration, done } = useDemo();
  const path = norm(usePathname() ?? "");
  const empty = appMode(declaration, done) === "empty";
  const onUpload = path === norm(STEPS[0].href);

  return (
    <div className={cx("mx-auto w-full max-w-[1600px] px-4 pt-4 sm:px-6 lg:pb-10", empty ? "pb-10" : "pb-24")}>
      <DeclarationLine />
      <StepNav />
      <div className={cx("mt-6 grid gap-6", !empty && "lg:grid-cols-[minmax(0,1fr)_340px]")}>
        <main
          id="main"
          className={cx(
            "min-w-0 rounded-panel border border-rule bg-card p-4 sm:p-8 lg:self-start",
            empty && "mx-auto w-full max-w-[960px]",
          )}
        >
          {empty && !onUpload ? <NoInvoiceYet path={path} /> : children}
        </main>
        {empty ? null : (
          <aside className="hidden lg:block" aria-label="Declaration draft">
            <div
              role="region"
              aria-label="Bill of Entry draft, scrolls"
              tabIndex={0}
              className="sticky top-[72px] max-h-[calc(100dvh-88px)] overflow-y-auto pr-1"
            >
              <DeclarationRail />
            </div>
          </aside>
        )}
      </div>
      {empty ? null : <RailDrawer />}
    </div>
  );
}
