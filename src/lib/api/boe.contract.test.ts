// Runs only against a real backend: CLEARPATH_API_URL=http://localhost:8000 npm test.
// It checks that what the website sends is what the API accepts, and that the answer still
// fits the screens. If the response shape changes, save a fresh answer to __fixtures__.

import { describe, expect, test } from "vitest";
import { DEFAULT_HS_PICK } from "@/lib/declaration";
import type { Uploaded } from "@/lib/uploaded";
import { UPLOADED, UPLOADED_PICK } from "./__fixtures__/uploaded-invoice";
import { BOE_PATH, boeRequest, toLiveBoe, uploadedRequest, type BoeResponse } from "./boe";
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

describe.skipIf(!base)("the ClearPath API takes an uploaded invoice's Bill of Entry request", () => {
  const draft = (u: Uploaded, pick: Record<string, string> = {}) =>
    postJson<BoeResponse>(base as string, BOE_PATH, uploadedRequest(u, pick, {}, KNOWN));

  test("with only the required details", async () => {
    const live = toLiveBoe(await draft(UPLOADED, UPLOADED_PICK));

    expect(live.draft.items).toHaveLength(4);
    expect(live.totalTax).toBeGreaterThan(0);
    // Nothing is assumed to be on file.
    expect(live.permits.some((p) => p.status === "on file")).toBe(false);
  });

  test("with every optional detail too, and no code yet", async () => {
    const details = {
      ...UPLOADED.details,
      lcNumber: "LC-9",
      lcAmount: "50,000.00",
      lcDate: "2026-10-01",
      vessel: "TEST VESSEL 1E",
      flag: "pa",
      portOfEntry: "BDCGP",
      manifest: "2026/1",
      manifestLine: "4",
      containers: "ABCU 123456 7, ABCU 765432 1",
      grossKg: "1155.8",
      inlandMode: "road",
      cpc: "4000000",
      paymentMode: "CASH",
      shippingMarks: "TEST/CTG",
    };
    const live = toLiveBoe(await draft({ ...UPLOADED, details }));

    expect(live.provisional).toBe(true);
    expect(live.draft.items.every((i) => i.noTaxReason)).toBe(true);
  });
});
