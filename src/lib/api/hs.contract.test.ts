// Runs only against a real backend: CLEARPATH_API_URL=http://localhost:8000 npm test.
// It checks that the API takes the website's HS requests and that its answers fit the
// Classify step. If a response's shape changes, save fresh answers to __fixtures__.

import { describe, expect, test } from "vitest";
import { SAMPLE_DECLARATION } from "@/lib/current-declaration";
import { hsCandidates, lineItems } from "@/lib/sample-data";
import { boeRequest, fetchBoe } from "./boe";
import { fetchCode, fetchSuggestions, hsConsignment } from "./hs";

const base = process.env.CLEARPATH_API_URL?.replace(/\/+$/, "") as string;
const invoice = hsConsignment(SAMPLE_DECLARATION);

describe.skipIf(!base)("the ClearPath API takes the website's HS code requests", () => {
  test("every line gets three codes, each with its reason and its tax", async () => {
    const { byLine, taxError } = await fetchSuggestions(base, invoice);

    expect(taxError).toBeUndefined();
    for (const line of lineItems) {
      expect(byLine[line.lineNo]).toHaveLength(3);
      for (const code of byLine[line.lineNo]) {
        expect(code.reason).not.toBe("");
        expect(code.taxBdt === undefined).toBe(code.rates === null);
      }
    }
  });

  test("a typed code is taxed to the taka as the mockup taxed it", async () => {
    for (const { lineNo, candidates } of hsCandidates) {
      const [c] = candidates;
      await expect(fetchCode(base, invoice, lineNo, c.code)).resolves.toMatchObject({
        ttiPct: c.ttiPct,
        taxBdt: c.taxIfChosenBdt,
      });
    }
  });

  test("a duty set in taka comes back with the reason and no tax", async () => {
    const sugar = await fetchCode(base, invoice, 1, "1701.14.00");

    expect(sugar.manualReason).toContain("by hand");
    expect(sugar.taxBdt).toBeUndefined();
  });

  test("a code outside the tariff is refused by name", async () => {
    await expect(fetchCode(base, invoice, 1, "1111.11.11")).rejects.toThrow("1111.11.11 is not in the 2026-27 tariff");
  });

  test("the Bill of Entry taxes a live code as the Classify step showed it", async () => {
    const { byLine } = await fetchSuggestions(base, invoice);
    const pick = Object.fromEntries(lineItems.map((l) => [String(l.lineNo), byLine[l.lineNo][2]]));
    const codes = Object.fromEntries(Object.entries(pick).map(([line, o]) => [line, o.code]));

    const boe = await fetchBoe(base, boeRequest(codes, {}, new Set()));

    expect(boe.draft.items.map((i) => [i.hsCode, i.taxTotal])).toEqual(
      Object.values(pick).map((o) => [o.code, o.taxBdt]),
    );
  });
});
