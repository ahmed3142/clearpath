import { DeclarationRail } from "@/components/app/DeclarationRail";
import { RailDrawer } from "@/components/app/RailDrawer";
import { StepNav } from "@/components/app/StepNav";
import { consignment, lineItems } from "@/lib/sample-data";

/** Steps (left from xl, top below) · step content · Bill of Entry rail (right from lg, drawer below). */
export default function DeclarationLayout({ children }: LayoutProps<"/app/declaration">) {
  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 pt-4 pb-24 sm:px-6 lg:pb-10">
      <p className="mb-3 text-sm text-ink-2">
        <span className="font-medium text-ink">{consignment.id}</span> · {consignment.importer.name} ·{" "}
        {lineItems.length} lines · {consignment.transport.vessel}
      </p>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-6 xl:grid-cols-[232px_minmax(0,1fr)_340px]">
        <div className="min-w-0 lg:col-span-2 xl:col-span-1">
          <div className="xl:sticky xl:top-[72px]">
            <StepNav />
          </div>
        </div>
        <main id="main" className="min-w-0 rounded-panel border border-rule bg-card p-4 sm:p-6 lg:self-start">
          {children}
        </main>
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
      </div>
      <RailDrawer />
    </div>
  );
}
