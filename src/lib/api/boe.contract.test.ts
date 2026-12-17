// Runs only against a real backend: CLEARPATH_API_URL=http://localhost:8000 npm test.
// It checks that what the website sends is what the API accepts, and that the answer still
// fits the screens. If the response shape changes, save a fresh answer to __fixtures__.

import { describe, expect, test } from "vitest";
import { DEFAULT_HS_PICK } from "@/lib/declaration";
import { BOE_PATH, boeRequest, toLiveBoe, type BoeResponse } from "./boe";
import { postJson } from "./client";

const base = process.env.CLEARPATH_API_URL?.replace(/\/+$/, "");
const KNOWN = new Set(["btrc-noc-radio", "btrc-enlistment", "bsti-led-lamp", "btrc-noc-bluetooth"]);

describe.skipIf(!base)("the ClearPath API takes the website's Bill of Entry request", () => {
  const draft = (hsPick: Record<string, string>, permitAction: Record<string, "applied" | undefined> = {}) =>
    postJson<BoeResponse>(base as string, BOE_PATH, boeRequest(hsPick, permitAction, KNOWN)).then(toLiveBoe);

  test("the sample consignment reproduces the mockup's taxes", async () => {
    const live = await draft({ ...DEFAULT_HS_PICK });

    expect(live.totalTax).toBe(4_095_437);
    expect(live.checks.find((c) => c.id === "hs-confirmed")?.result).toBe("confirm");
  });

  test("confirming the last code and receiving every permit makes it ready to file", async () => {
    const received = { "btrc-noc-router": "applied" } as const;

    const live = await draft({ ...DEFAULT_HS_PICK, "3": "8539.52.00" }, received);

    expect(live.readyToFile).toBe(true);
    expect(live.provisional).toBe(false);
  });

  test("a different code changes the tax and the permits", async () => {
    const live = await draft({ ...DEFAULT_HS_PICK, "3": "9405.11.00" });

    expect(live.totalTax).not.toBe(4_095_437);
    expect(live.permits.some((p) => p.id === "bsti-led-lamp")).toBe(false);
  });
});
