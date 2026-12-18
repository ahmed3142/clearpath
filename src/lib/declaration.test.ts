import { afterEach, describe, expect, test, vi } from "vitest";
import { SAMPLE_DECLARATION as SAMPLE } from "@/lib/current-declaration";
import fixture from "@/lib/api/__fixtures__/boe-sample-response.json";
import { toLiveBoe, type BoeResponse } from "@/lib/api/boe";
import {
  DEFAULT_HS_PICK,
  blockingPermits,
  classificationFor,
  permitActionFor,
  permitsToCheck,
  resolveHs,
  toCodeInfo,
  type HsCodeInfo,
} from "./declaration";
import { dutyRows, dutySums } from "@/components/app/duty/duty-rows";
import { parse } from "./demo-store";
import { permits as samplePermits } from "./sample-data";

const led = classificationFor(3)!;
const MANUAL = "Customs duty is BDT 25.00 per ml, not a percentage. Work out this line's tax by hand.";
/** Codes the model can suggest and the sample does not have. */
const spotlight: HsCodeInfo = {
  code: "9405.42.00",
  description: "Other, designed for use solely with light-emitting diode (LED) light sources",
  rates: { cd: 25, sd: 45, vat: 15, ait: 5, rd: 5, at: 7.5 },
  ttiPct: 135.91,
};
const vape: HsCodeInfo = { code: "2404.12.10", description: "Vape", rates: null, ttiPct: null, manualReason: MANUAL };

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("a picked code the sample does not have", () => {
  const pick = { ...DEFAULT_HS_PICK, "3": spotlight.code };

  test("is confirmed, with the wording and rates kept beside it", () => {
    expect(resolveHs(led, pick, { "3": spotlight })).toEqual({
      code: spotlight.code,
      confirmed: true,
      byAgent: true,
      candidate: undefined,
      info: spotlight,
    });
    // Facts about another code are never shown for this one.
    expect(resolveHs(led, pick, { "3": vape }).info).toBeUndefined();
  });

  test("counts at its own rates in the sample's total", () => {
    const { totalTax, provisional } = dutySums(dutyRows(SAMPLE, pick, undefined, { "3": spotlight }));
    expect(provisional).toBe(false);
    // The sample taxes the LED line at 5,14,460. At 45% SD the API says 10,88,272.
    expect(totalTax).toBe(4_095_437 - 514_460 + 1_088_272);
  });

  test("is left out of the sample's total when it has no percentage, or nothing is known of it", () => {
    const without = { totalTax: 4_095_437 - 514_460, leftOut: "line 3" };
    const byHand = dutyRows(SAMPLE, { ...pick, "3": vape.code }, undefined, { "3": vape });
    expect(byHand[2]).toMatchObject({ hsCode: vape.code, noTaxReason: MANUAL });
    expect(dutySums(byHand)).toMatchObject(without);
    expect(dutySums(dutyRows(SAMPLE, pick))).toMatchObject(without);
  });
});

describe("a site connected to the API", () => {
  test("starts with no code confirmed: the agent confirms each one", async () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://api.test");
    vi.resetModules();
    const live = await import("./declaration");

    expect(live.DEFAULT_HS_PICK).toEqual({});
    expect(live.allHsConfirmed({}, SAMPLE.classifications)).toBe(false);
    expect(live.unconfirmedLines({}, SAMPLE.classifications)).toHaveLength(6);
    expect(live.resolveHs(led, { "3": "8539.52.00" })).toMatchObject({ confirmed: true, byAgent: true });
  });
});

describe("the stored state", () => {
  const stored = (hsPick: unknown, hsInfo: unknown) => parse(JSON.stringify({ hsPick, hsInfo }));

  test("keeps a code from the API with its facts", () => {
    const state = stored({ "3": spotlight.code }, { "3": { ...spotlight, taxBdt: 1 } });
    expect(state.hsPick["3"]).toBe(spotlight.code);
    expect(state.hsInfo).toEqual({ "3": spotlight });
  });

  test("drops a code outside the sample whose facts are missing, broken or another code's", () => {
    for (const info of [undefined, { ...spotlight, rates: { cd: 25 } }, vape]) {
      const state = stored({ "3": spotlight.code }, { "3": info });
      expect(state.hsPick["3"]).toBeUndefined();
      expect(state.hsInfo).toEqual({});
    }
    expect(stored({ L3: spotlight.code }, { L3: spotlight }).hsPick).toEqual(DEFAULT_HS_PICK);
  });

  test("keeps a sample pick stored without facts", () => {
    expect(stored({ "3": "9405.11.00" }, undefined).hsPick["3"]).toBe("9405.11.00");
  });
});

test("a code's facts keep only what the screens read", () => {
  expect(toCodeInfo(vape)).toEqual(vape);
  expect(toCodeInfo({ ...vape, manualReason: undefined })).toBeUndefined();
  expect(toCodeInfo("2404.12.10")).toBeUndefined();
});

const livePermits = toLiveBoe(fixture as BoeResponse).permits;

describe("permitActionFor", () => {
  test("finds an action under the sample's id or the API's", () => {
    expect(permitActionFor({ "btrc-noc-router": "applied" }, "btrc-noc-radio")).toBe("applied");
    expect(permitActionFor({ "btrc-noc-radio": "applied" }, "btrc-noc-router")).toBe("applied");
    expect(permitActionFor({ "btrc-noc-bluetooth": "applied" }, "btrc-noc-bluetooth")).toBe("applied");
    expect(permitActionFor({ "btrc-noc-router": "applied" }, "btrc-noc-bluetooth")).toBeUndefined();
  });
});

describe("blocking permits", () => {
  test("the router NOC blocks on both lists until it is received, under either id", () => {
    expect(blockingPermits({}, livePermits).map((p) => p.id)).toEqual(["btrc-noc-radio"]);
    expect(blockingPermits({}, samplePermits).map((p) => p.id)).toEqual(["btrc-noc-router"]);

    // Marked on the API's list, then the screens fall back to the sample: still received.
    expect(blockingPermits({ "btrc-noc-radio": "applied" }, samplePermits)).toEqual([]);
    expect(blockingPermits({ "btrc-noc-router": "applied" }, livePermits)).toEqual([]);
  });

  test("the earbuds and smartwatch NOC waits for confirmation, not a block", () => {
    expect(permitsToCheck({}, livePermits).map((p) => p.id)).toEqual(["btrc-noc-bluetooth"]);
  });
});
