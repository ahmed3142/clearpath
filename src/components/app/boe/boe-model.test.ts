import { describe, expect, test } from "vitest";
import fixture from "@/lib/api/__fixtures__/boe-sample-response.json";
import { toLiveBoe, type BoeResponse } from "@/lib/api/boe";
import { DEFAULT_HS_PICK } from "@/lib/declaration";
import { asycudaText, checkViews, declarationTotal, itemViews, untaxedLines } from "./boe-model";

const live = toLiveBoe(fixture as BoeResponse);
const hsPick = { ...DEFAULT_HS_PICK };

describe("with the API's Bill of Entry", () => {
  test("items carry the API's Box 47, not a recomputation", () => {
    const items = itemViews(hsPick, live);

    expect(declarationTotal(items)).toBe(live.totalTax);
    expect(items[0].field("31")?.value).toBe(live.draft.items[0].boxes[0].value);
    // The LED line is still unconfirmed in the demo, so its tax stays provisional.
    expect(items.map((i) => i.provisional)).toEqual([false, false, true, false, false, false]);
  });

  test("failing and waiting checks block filing, with a link to where to fix them", () => {
    const checks = checkViews(hsPick, {}, live);
    const blockers = checks.filter((c) => c.blocking);

    expect(blockers.map((c) => [c.id, c.kind])).toEqual([
      ["permits", "fail"],
      ["hs-confirmed", "confirm"],
    ]);
    expect(blockers.map((c) => c.fix?.href)).toEqual(["/app/declaration/permits/", "/app/declaration/classify/"]);
    expect(checks.find((c) => c.id === "vat-wording-1")).toMatchObject({ kind: "warn", blocking: false });
  });

  test("the plain text for ASYCUDA is the API's draft", () => {
    const text = asycudaText(hsPick, live);

    expect(text).toContain("  Description of Goods: WIFI6 AX3000 DUAL BAND ROUTER");
    expect(text).toContain("Total declaration BDT: 4,095,437.00 (provisional, until every HS code is confirmed)");
    expect(text).not.toContain("sample results");
  });
});

describe("without it", () => {
  test("the sample draft and checks are used as before", () => {
    expect(declarationTotal(itemViews({ ...hsPick, "3": "8539.52.00" }))).toBe(4_095_437);
    expect(checkViews(hsPick, {}).some((c) => c.id === "btrc-noc-missing")).toBe(true);
  });
});

describe("a line the API could not tax", () => {
  const response = structuredClone(fixture) as BoeResponse;
  response.draft.items[4] = { ...response.draft.items[4], taxes: [], taxTotal: null, noTaxReason: "No HS code yet" };
  const gap = toLiveBoe(response);

  test("counts nothing towards the total and is named as left out", () => {
    const items = itemViews(hsPick, gap);

    expect(items[4].taxTotal).toBe(0);
    expect(declarationTotal(items)).toBe(live.totalTax - live.draft.items[4].taxTotal);
    expect(untaxedLines(items)).toBe("line 5");
    expect(untaxedLines(itemViews(hsPick, live))).toBeUndefined();
  });

  test("the copied text gives the reason instead of a table of zeros", () => {
    const text = asycudaText(hsPick, gap);

    expect(text).toContain("Box 47 Calculation of taxes: none worked out. No HS code yet.");
    expect(text).toMatch(/Total declaration BDT: [\d,.]+ \(provisional, until every HS code is confirmed\) \(leaves out line 5, with no tax worked out\)/);
  });
});
