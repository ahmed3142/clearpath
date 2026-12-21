import { useId } from "react";
import { CircleAlert } from "lucide-react";
import { bdt, pct } from "@/lib/format";
import { validations, type DutyResult } from "@/lib/sample-data";
import { Explain } from "@/components/app/Explain";
import { vatIfCharged } from "./duty-rows";

const SRO_URL = validations.find((v) => v.id === "router-vat-wording")?.source;

/**
 * The router VAT ambiguity: the tariff says 0% VAT, the exemption SRO names the code only
 * as "computer modem". Carbon, because the agent has to confirm the treatment. The figures
 * are worked out from the line's own taxes, so they are the API's when those are.
 */
export function RouterVatWarning({
  result,
  line,
  consignmentTax,
  leftOut,
}: {
  result: DutyResult;
  /** The line of an uploaded invoice, whose goods may not be a router. Absent on the sample. */
  line?: { lineNo: number; shortName: string };
  /** consignment taxes at the current picks, without router VAT */
  consignmentTax: number;
  /** lines consignmentTax does not count, "line 5" */
  leftOut?: string;
}) {
  const titleId = useId();
  const e = vatIfCharged(result);
  return (
    <section aria-labelledby={titleId} className="rounded-card border border-rule-strong bg-card px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <h2 id={titleId} className="flex items-center gap-2 text-sm font-medium text-carbon-ink">
          <CircleAlert className="size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          {line ? `Line ${line.lineNo} VAT needs your confirmation` : "Router VAT needs your confirmation"}
        </h2>
        {SRO_URL ? (
          <a
            href={SRO_URL}
            target="_blank"
            rel="noreferrer"
            className="text-sm font-medium whitespace-nowrap text-carbon-ink underline decoration-carbon/60 hover:decoration-carbon-ink sm:ml-auto"
          >
            SRO 127 (PDF)
          </a>
        ) : null}
      </div>
      <p className="mt-1 pl-6 text-sm text-ink tabular-nums">
        At {pct(e.vatPct)} VAT: <span className="font-medium">+{bdt(e.extraVat)}</span> on{" "}
        {line ? `line ${line.lineNo}` : "the routers"} · consignment{" "}
        <span className="font-medium">{bdt(consignmentTax + e.extraVat)}</span>
        {leftOut ? `, without ${leftOut}` : ""}
      </p>
      <Explain>
        <div className="mt-2 flex max-w-[72ch] flex-col gap-1.5 pl-6 text-sm text-ink-2">
          <p>
            The operative tariff shows {pct(result.rates.vat)} VAT for {result.hsCode}, so this estimate charges{" "}
            {result.vat === 0 ? "none" : "only that"}. The VAT exemption order,{" "}
            <span className="whitespace-nowrap">SRO 127-Ain/2026/332-Mushak</span>, exempts this code at import only
            as &ldquo;computer modem&rdquo;. The word &ldquo;router&rdquo; appears only in its trader-stage table.
          </p>
          <p>
            If customs charges {pct(e.vatPct)} VAT, tax on {line ? "this line" : "the routers"} rises to{" "}
            {bdt(e.totalTax)} (TTI {pct(e.ttiPct)} instead of {pct(result.ttiPct)}).
          </p>
          <p>
            In plain words: the tariff book and the exemption order
            {line ? " do not name the same goods." : " disagree about routers."} Confirm the treatment with the
            assessing officer before you file, or plan for the higher figure.
          </p>
        </div>
      </Explain>
    </section>
  );
}
