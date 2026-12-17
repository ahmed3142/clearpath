import { describe, expect, test } from "vitest";
import fixture from "@/lib/api/__fixtures__/boe-sample-response.json";
import { toLiveBoe, type BoeResponse } from "@/lib/api/boe";
import { blockingPermits, permitActionFor, permitsToCheck } from "./declaration";
import { permits as samplePermits } from "./sample-data";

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
