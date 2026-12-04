import { useId } from "react";
import { CircleAlert } from "lucide-react";
import { bdt, pct } from "@/lib/format";
import { routerVatExposure, validations } from "@/lib/sample-data";

const SRO_URL = validations.find((v) => v.id === "router-vat-wording")?.source;

/**
 * The router VAT ambiguity: the tariff says 0% VAT, the exemption SRO names the code only
 * as "computer modem". Carbon, because the agent has to confirm the treatment.
 */
export function RouterVatWarning({
  code,
  ttiPct,
  consignmentTax,
}: {
  code: string;
  ttiPct: number;
  /** consignment taxes at the current picks, without router VAT */
  consignmentTax: number;
}) {
  const titleId = useId();
  const e = routerVatExposure;
  return (
    <section aria-labelledby={titleId} className="rounded-card border border-carbon/40 bg-carbon-tint px-4 py-3">
      <h2 id={titleId} className="flex items-center gap-2 text-sm font-medium text-carbon-ink">
        <CircleAlert className="size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
        Router VAT needs your confirmation
      </h2>
      <div className="mt-1.5 flex max-w-[72ch] flex-col gap-1.5 pl-6 text-sm text-ink">
        <p>
          The operative tariff shows 0% VAT for {code}, so this estimate charges none. The VAT exemption order,{" "}
          <span className="whitespace-nowrap">SRO 127-Ain/2026/332-Mushak</span>, exempts this code at import only as
          &ldquo;computer modem&rdquo;. The word &ldquo;router&rdquo; appears only in its trader-stage table.
        </p>
        <p>
          If customs charges {pct(e.vatPctIfCharged)} VAT, tax on the routers rises by{" "}
          <span className="font-medium">{bdt(e.extraVatBdt)}</span>, to {bdt(e.totalTaxIfCharged)} (TTI{" "}
          {pct(e.ttiIfChargedPct)} instead of {pct(ttiPct)}), and taxes on the consignment to{" "}
          <span className="font-medium">{bdt(consignmentTax + e.extraVatBdt)}</span>.
        </p>
        <p className="text-ink-2">
          In plain words: the tariff book and the exemption order disagree about routers. Confirm the treatment with the
          assessing officer before you file, or plan for the higher figure.
          {SRO_URL ? (
            <>
              {" "}
              <a
                href={SRO_URL}
                target="_blank"
                rel="noreferrer"
                className="font-medium whitespace-nowrap text-carbon-ink underline"
              >
                SRO 127 (PDF)
              </a>
            </>
          ) : null}
        </p>
      </div>
    </section>
  );
}
