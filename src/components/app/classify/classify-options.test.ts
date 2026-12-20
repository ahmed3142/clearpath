import { describe, expect, test } from "vitest";
import boeFixture from "@/lib/api/__fixtures__/boe-sample-response.json";
import { toLiveBoe, type BoeResponse } from "@/lib/api/boe";
import { classificationFor, resolveHs, type HsCodeInfo } from "@/lib/declaration";
import { lineItems } from "@/lib/sample-data";
import {
  codeCost,
  confirmedOption,
  costSentence,
  nearestHeading,
  sampleOptions,
  taxSpread,
  withOwnCodes,
  type CodeOption,
} from "./classify-options";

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

describe("what the choice of code changes", () => {
  const options = [option("b", 20_000), option("a", 10_000), option("c", 1_40_000), option("by hand")];
  const pair = (confirmed?: string) => {
    const cost = codeCost(options, confirmed);
    return cost && [cost.low.code, cost.high.code, costSentence(cost, confirmed)];
  };

  test("before a code is confirmed, sets the least taxed against the most, and calls neither right", () => {
    expect(pair()).toEqual(["a", "c", "Declared as c, these goods carry ৳1,30,000 more tax than as a."]);
  });

  test("after, compares the agent's own code with the most taxed", () => {
    expect(pair("b")).toEqual([
      "b",
      "c",
      "You confirmed b. Declared as c, the same goods would have carried ৳1,20,000 more tax.",
    ]);
  });

  test("points to no cheaper code once the agent confirms the most taxed", () => {
    expect(pair("c")).toBeUndefined();
    expect(codeCost([...options, option("d", 1_40_000)], "d")).toBeUndefined();
  });

  test("says nothing when the confirmed code has no tax to compare, or the codes cost the same", () => {
    expect(pair("by hand")).toBeUndefined();
    expect(pair("not in the list")).toBeUndefined();
    expect(codeCost([option("a", 10), option("b", 10)], "a")).toBeUndefined();
    expect(codeCost([option("a", 10)])).toBeUndefined();
  });
});
