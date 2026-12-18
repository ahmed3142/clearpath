import { describe, expect, test } from "vitest";
import { SAMPLE_DECLARATION as SAMPLE } from "@/lib/current-declaration";
import fixture from "@/lib/api/__fixtures__/boe-sample-response.json";
import { toLiveBoe, type BoeResponse } from "@/lib/api/boe";
import { DEFAULT_HS_PICK } from "@/lib/declaration";
import { dutyTable, dutyTotals, routerVatExposure } from "@/lib/sample-data";
import { dutyRows, dutySums, largestTaxLine, valueBasis, vatIfCharged } from "./duty-rows";

const hsPick = { ...DEFAULT_HS_PICK };
const response = fixture as BoeResponse;
const live = toLiveBoe(response);

/** The saved answer, changed by the test. */
function answer(change: (r: BoeResponse) => void) {
  const r = structuredClone(response);
  change(r);
  return toLiveBoe(r);
}

function untax(r: BoeResponse, ...lineNos: number[]) {
  r.draft.items = r.draft.items.map((i) =>
    lineNos.includes(i.lineNo) ? { ...i, taxes: [], taxTotal: null, noTaxReason: "Duty is set by hand" } : i,
  );
}

describe("with the API's Bill of Entry", () => {
  test("every line is the API's, down to the working behind it", () => {
    const rows = dutyRows(SAMPLE, hsPick, live);

    // The mockup's published table is the known right answer for these six lines.
    expect(rows.map((r) => r.result)).toEqual(dutyTable);
    expect(rows.map((r) => r.confirmed)).toEqual([true, true, false, true, true, true]);
  });

  test("the totals add up to the API's own", () => {
    const sums = dutySums(dutyRows(SAMPLE, hsPick, live));

    expect(sums.totalTax).toBe(response.totalTaxBdt);
    expect(sums).toMatchObject({ avBdt: 8_906_008, effectivePct: 45.99, cifUsd: 70_684, taxedLines: 6, provisional: true });
    expect(sums.leftOut).toBeUndefined();
  });

  test("figures follow the answer, not the sample", () => {
    const changed = answer((r) => {
      const item = r.draft.items[1];
      item.taxes = item.taxes.map((t) => (t.type === "CD" ? { ...t, ratePct: 10, amount: 175_641 } : t));
      item.taxTotal = 865_029;
      r.draft.general.find((b) => b.box === "22")!.value = "USD 80,000.00";
      r.draft.general.find((b) => b.box === "23")!.value = "130.5000";
    });
    const row = dutyRows(SAMPLE, hsPick, changed)[1];

    expect(row.result).toMatchObject({ cd: 175_641, totalTax: 865_029, exchangeRate: 130.5 });
    expect(row.result?.rates.cd).toBe(10);
    expect(dutySums(dutyRows(SAMPLE, hsPick, changed)).cd).toBe(dutyTotals.cd - 439_101 + 175_641);
    expect(valueBasis(changed)).toEqual({ invoiceValue: "USD 80,000.00", usdBdt: 130.5 });
  });

  test("a line shows the code the API taxed it at, even after the agent picks another", () => {
    const row = dutyRows(SAMPLE, { ...hsPick, "3": "9405.11.00" }, live)[2];

    expect(row).toMatchObject({ hsCode: "8539.52.00", confirmed: true });
    expect(row.result?.hsCode).toBe("8539.52.00");
  });
});

describe("a line the API could not tax", () => {
  const gap = answer((r) => untax(r, 5));
  const rows = dutyRows(SAMPLE, hsPick, gap);

  test("has its reason and no figures", () => {
    expect(rows[4].result).toBeUndefined();
    expect(rows[4].noTaxReason).toBe("Duty is set by hand");
  });

  test("is named as left out of the totals", () => {
    const sums = dutySums(rows);

    expect(sums).toMatchObject({ taxedLines: 5, leftOut: "line 5", totalTax: 4_095_437 - 454_326 });
    expect(dutySums(dutyRows(SAMPLE, hsPick, answer((r) => untax(r, 4, 5)))).leftOut).toBe("lines 4 and 5");
  });

  test("is never the line picked out for its tax", () => {
    expect(largestTaxLine(dutyRows(SAMPLE, hsPick, answer((r) => untax(r, 1, 2))))).toBe(6);
  });

  test("without a code says so, and is not what makes the total provisional", () => {
    const noCode = answer((r) => {
      untax(r, 3);
      r.draft.items[2].hsCode = null;
    });
    const noCodeRows = dutyRows(SAMPLE, hsPick, noCode);

    expect(noCodeRows[2].hsCode).toBeUndefined();
    expect(dutySums(noCodeRows)).toMatchObject({ provisional: false, leftOut: "line 3" });
  });

  test("when no line has a tax, nothing is counted", () => {
    const none = dutyRows(SAMPLE, hsPick, answer((r) => untax(r, 1, 2, 3, 4, 5, 6)));

    expect(dutySums(none).taxedLines).toBe(0);
    expect(largestTaxLine(none)).toBe(1);
  });
});

describe("router VAT in doubt", () => {
  test("the cost of 15% VAT comes from the answer and matches the API's own check", () => {
    const row = dutyRows(SAMPLE, hsPick, live)[0];
    const check = live.checks.find((c) => c.id === "vat-wording-1");

    expect(row.vatInDoubt).toBe(true);
    expect(vatIfCharged(row.result!)).toEqual({
      vatPct: routerVatExposure.vatPctIfCharged,
      extraVat: routerVatExposure.extraVatBdt,
      totalTax: routerVatExposure.totalTaxIfCharged,
      ttiPct: routerVatExposure.ttiIfChargedPct,
    });
    expect(check?.detail).toContain("rises by ৳3,64,390 (TTI 36.75% instead of 20.25%)");
  });

  test("is raised only where the API raises it, and never on a line with no tax", () => {
    const unraised = answer((r) => {
      r.checks = r.checks.filter((c) => c.id !== "vat-wording-1");
    });

    expect(dutyRows(SAMPLE, hsPick, unraised).some((r) => r.vatInDoubt)).toBe(false);
    expect(dutyRows(SAMPLE, hsPick, answer((r) => untax(r, 1)))[0].vatInDoubt).toBe(false);
  });
});

describe("without it", () => {
  test("the sample figures are used as before", () => {
    const rows = dutyRows(SAMPLE, hsPick);

    expect(rows.map((r) => r.result)).toEqual(dutyTable);
    expect(rows.map((r) => r.vatInDoubt)).toEqual([true, false, false, false, false, false]);
    expect(dutySums(rows)).toMatchObject({ totalTax: dutyTotals.totalTax, avBdt: dutyTotals.avBdt, provisional: true });
    expect(valueBasis()).toEqual({ invoiceValue: "USD 70,684.00", usdBdt: 124.75 });
  });

  test("another code is worked out from its sample rates", () => {
    const rows = dutyRows(SAMPLE, { ...hsPick, "3": "9405.11.00" });

    expect(rows[2]).toMatchObject({ hsCode: "9405.11.00", confirmed: true });
    expect(dutySums(rows).totalTax).toBeGreaterThan(dutyTotals.totalTax);
  });
});
