import { describe, expect, test } from "vitest";
import boeFixture from "@/lib/api/__fixtures__/boe-sample-response.json";
import { toLiveBoe, type BoeResponse } from "@/lib/api/boe";
import { classificationFor, resolveHs, type HsCodeInfo } from "@/lib/declaration";
import { lineItems } from "@/lib/sample-data";
import { confirmedOption, nearestHeading, sampleOptions, taxSpread, withOwnCodes, type CodeOption } from "./classify-options";

const led = classificationFor(3)!;
const line = lineItems[2];
const sample = sampleOptions(led);
const boe = toLiveBoe(boeFixture as BoeResponse);
const option = (code: string, taxBdt?: number): CodeOption => ({
  code,
  description: code,
  rates: null,
  ttiPct: null,
  reason: "",
  taxBdt,
});
const spotlight: HsCodeInfo = {
  code: "9405.42.00",
  description: "Other",
  rates: { cd: 25, sd: 45, vat: 15, ait: 5, rd: 5, at: 7.5 },
  ttiPct: 135.91,
};
const confirm = (info: HsCodeInfo) => resolveHs(led, { "3": info.code }, { "3": info });

test("the sample's codes keep their sample confidence and tax", () => {
  expect(sample.map((o) => [o.code, o.confidence, o.taxBdt])).toEqual([
    ["8539.52.00", 0.58, 514460],
    ["9405.11.00", 0.31, 1279542],
    ["8539.51.00", 0.11, 514460],
  ]);
});

describe("withOwnCodes", () => {
  test("adds the typed and the confirmed code once each, after the suggestions", () => {
    const codes = (typed?: string, confirmed?: string) =>
      withOwnCodes([option("a"), option("b")], typed ? option(typed) : undefined, confirmed ? option(confirmed) : undefined)
        .map((o) => o.code)
        .join("");

    expect([codes(), codes("c"), codes("c", "d"), codes("c", "c"), codes("a", "b")]).toEqual(["ab", "abc", "abcd", "abc", "ab"]);
  });
});

describe("confirmedOption", () => {
  test("with the API, takes the tax from the draft, and only for the same code", () => {
    const ledLamp = { ...spotlight, code: "8539.52.00" };

    expect(confirmedOption(confirm(ledLamp), line.lineNo, true, boe)?.taxBdt).toBe(514460);
    expect(confirmedOption(confirm(spotlight), line.lineNo, true, boe)?.taxBdt).toBeUndefined();
  });

  test("on the sample, works the tax out at the code's own rates, or not at all", () => {
    const manual = { ...spotlight, rates: null, ttiPct: null, manualReason: "BDT 25 per ml" };

    expect(confirmedOption(confirm(spotlight), line.lineNo, false)?.taxBdt).toBe(1_088_272);
    expect(confirmedOption(confirm(manual), line.lineNo, false)).toMatchObject({ manualReason: "BDT 25 per ml", ttiPct: null });
    expect(confirmedOption(confirm(manual), line.lineNo, false)?.taxBdt).toBeUndefined();
  });

  test("is nothing for an unconfirmed line", () => {
    expect(confirmedOption(resolveHs(led, {}), line.lineNo, true, boe)).toBeUndefined();
  });
});

test("nearestHeading skips a heading that reads only Other", () => {
  expect(nearestHeading("Primary cells and primary batteries")).toBe("Primary cells and primary batteries");
  expect(nearestHeading("Electric accumulators > Other")).toBe("Electric accumulators");
  expect(nearestHeading("Other")).toBe("Other");
  expect(nearestHeading(undefined)).toBeUndefined();
});

describe("taxSpread", () => {
  test("names the codes with the least and the most tax", () => {
    const spread = taxSpread([option("a", 20), option("b", 10), option("c"), option("d", 30)]);
    expect([spread?.low.code, spread?.high.code]).toEqual(["b", "d"]);
  });

  test("is nothing when the codes cost the same or too few are priced", () => {
    expect(taxSpread([option("a", 10), option("b", 10)])).toBeUndefined();
    expect(taxSpread([option("a", 10), option("b")])).toBeUndefined();
  });
});
