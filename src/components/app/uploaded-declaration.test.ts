// What the steps show for an uploaded invoice: its own values, the API's, and nothing of the
// sample consignment. The draft is the API's real answer to uploadedRequest(UPLOADED, …);
// save a fresh one when the response shape changes (see boe.contract.test.ts).

import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, test } from "vitest";
import draft from "@/lib/api/__fixtures__/boe-uploaded-response.json";
import extraction from "@/lib/api/__fixtures__/extract-clean.json";
import { DETAILS, UPLOADED, UPLOADED_PICK as PICK } from "@/lib/api/__fixtures__/uploaded-invoice";
import { toLiveBoe, uploadedRequest, type BoeResponse, type LiveBoe } from "@/lib/api/boe";
import type { Extraction } from "@/lib/api/extract";
import { hsConsignment } from "@/lib/api/hs";
import {
  declarationOf,
  doneSteps,
  permitsOf,
  type CurrentDeclaration,
  type UploadedDeclaration,
} from "@/lib/current-declaration";
import { allHsConfirmed, DEFAULT_HS_PICK, resolveHs, type HsCodeInfo } from "@/lib/declaration";
import { actions, getSnapshot, parse, type DemoApi } from "@/lib/demo-store";
import { usd } from "@/lib/format";
import { DETAIL_KEYS } from "@/lib/shipment-details";
import { consignment, lineItems, queue } from "@/lib/sample-data";
import { withDetail, withHeader, withLine } from "@/lib/uploaded";
import { asycudaText, checkViews, draftOf, itemViews } from "./boe/boe-model";
import { RAIL_BOXES } from "./DeclarationRail";
import { countOf, dutyRows, dutySums, valueBasis } from "./duty/duty-rows";
import { tickStep } from "./duty/TaxStackChart";
import { goodsOf, triggerLines } from "./permits/permit-view";

const boe = toLiveBoe(draft as BoeResponse);
const own = declarationOf(UPLOADED) as UploadedDeclaration;

/** Names, numbers and goods that belong to the sample only. */
const SAMPLE_VALUES = [
  consignment.id,
  ...[consignment.importer, consignment.exporter, consignment.cfAgent].flatMap((p) => [p.name.replace(" (sample)", ""), p.address]),
  consignment.importer.bin,
  consignment.importer.irc,
  consignment.cfAgent.ain,
  consignment.cfAgent.agentReference,
  consignment.invoice.number,
  consignment.lc.number,
  consignment.transport.blNumber,
  consignment.transport.container.number,
  consignment.transport.igmRotation,
  consignment.shippingMarks,
  "Bay Lantern",
  "sample",
  ...lineItems.flatMap((l) => [l.shortName, l.rawText]),
  ...queue.map((q) => q.importer),
]
  .map((s) => s.toLowerCase())
  // Both invoices sell a Wi-Fi 6 router; that name is the uploaded invoice's own.
  .filter((s) => !JSON.stringify(UPLOADED).toLowerCase().includes(s));

function leaks(shown: unknown): string[] {
  const all = JSON.stringify(shown).toLowerCase();
  return SAMPLE_VALUES.filter((s) => all.includes(s));
}

afterEach(() => actions.reset());

describe("nothing of the sample reaches an uploaded declaration", () => {
  test("with the API's draft", () => {
    const shown = {
      items: itemViews(own, PICK, boe),
      checks: checkViews(own, PICK, {}, boe),
      duty: dutyRows(own, PICK, boe),
      basis: valueBasis(boe),
      text: asycudaText(own, PICK, boe),
      permits: permitsOf(own, boe).map((p) => [goodsOf(own, p), triggerLines(own, p, PICK)]),
      codes: hsConsignment(own),
      request: uploadedRequest(UPLOADED, PICK, {}, new Set()),
    };

    expect(leaks(shown)).toEqual([]);
    expect(shown.duty[0].line.shortName).toBe("Wi-Fi 6 router AX1800 dual band");
    expect(shown.text).toContain("Bill of Entry draft, TEST-REF-1.");
  });

  test("without it there are no results at all, rather than the sample's", () => {
    expect(draftOf(own)).toBeUndefined();
    expect(itemViews(own, PICK)).toEqual([]);
    expect(dutyRows(own, PICK)).toEqual([]);
    expect(checkViews(own, PICK, {})).toEqual([]);
    expect(permitsOf(own, undefined)).toEqual([]);
    expect(asycudaText(own, PICK)).toBe("");
  });
});

describe("Box 42 in the rail", () => {
  const box42 = (declaration: CurrentDeclaration, live?: LiveBoe, hsPick: Record<string, string> = PICK) => {
    const state = { declaration, hsPick, hsInfo: {} } as unknown as DemoApi;
    const shown = RAIL_BOXES.find((b) => b.box === 42)!.value(state, { boe: live, working: false });
    return renderToStaticMarkup(createElement(Fragment, null, shown)).replace(/<[^>]+>/g, "|");
  };
  /** The API's answer, had it worked out no tax for these lines. */
  const without = (...lines: number[]): LiveBoe => {
    const answer = structuredClone(draft) as BoeResponse;
    answer.draft.items = answer.draft.items.map((i) =>
      lines.includes(i.lineNo) ? { ...i, taxes: [], taxTotal: null, noTaxReason: "Duty is set by hand" } : i,
    );
    return toLiveBoe(answer);
  };

  test("adds up every line when each has its tax", () => {
    expect(box42(own, boe)).toContain("USD 46,516.50|across 4 items, CIF");
  });

  test("leaves out a line with no tax worked out, names it, and agrees with the Duty step", () => {
    const rows = dutyRows(own, PICK, without(2));
    const shown = box42(own, without(2));

    expect(shown).toContain(usd(dutySums(rows).cifUsd));
    expect(shown).not.toContain("46,516.50");
    expect(shown).toContain("across 3 of 4 items, CIF|");
    expect(shown).toContain("Leaves out line 2, with no tax worked out");
    expect(box42(own, without(1, 2, 3, 4))).toBe("Not worked out");
  });

  test("is the invoice's CIF total on the sample too", () => {
    expect(box42(declarationOf(null), undefined, DEFAULT_HS_PICK)).toContain(`${usd(consignment.invoice.cifTotalUsd)}|across 6 items, CIF`);
  });

  test("one line is one item", () => {
    const rows = dutyRows(own, PICK, boe).slice(0, 1);
    expect(countOf(dutySums(rows), rows, "items")).toBe("1 item");
  });
});

describe("uploadedRequest", () => {
  const request = (u = UPLOADED, pick: Record<string, string> = {}, actionsTaken = {}, suggested = {}) =>
    uploadedRequest(u, pick, actionsTaken, new Set(["ccie-irc", "btrc-noc-radio"]), suggested);

  test("sends the invoice's values and the details as typed, cleaned up", () => {
    const u = withLine(withDetail(UPLOADED, "importerBin", "999888777-0001"), 1, "unit", "Pcs.");

    expect(request(u)).toMatchObject({
      reference: "TEST-REF-1",
      cpc: null,
      lc: null,
      onFile: [],
      importer: { bin: "9998887770001" },
      exporter: { country: "CN" },
      exchangeRate: { usdBdt: 121.5, asOf: "2026-11-30", isCustomsRate: false },
      invoice: { number: "LQE-26-01187", incoterm: "CIF", freightUsd: 1860, cifTotalUsd: 46516.5 },
      transport: { packages: 119, packageKind: "cartons", containers: [], manifestLine: null },
    });
    expect(request(u)?.lines[0]).toMatchObject({ unit: "PCS", fobUsd: 17820, packages: 60, marks: "C/NO. 1-60", origin: "CN" });
  });

  test("a line goes at the agent's code, or at the API's first suggestion unconfirmed", () => {
    const lines = request(UPLOADED, { "1": "8517.62.30" }, {}, { "1": "8517.62.50", "2": "8518.30.00" })?.lines;

    expect(lines?.map((l) => [l.hsCode, l.hsConfirmed])).toEqual([
      ["8517.62.30", true],
      ["8518.30.00", false],
      [null, false],
      [null, false],
    ]);
  });

  test("only what the agent marked is on file", () => {
    expect(request(UPLOADED, {}, { "ccie-irc": "applied" })?.onFile).toEqual(["ccie-irc"]);
  });

  test("there is none while anything is missing", () => {
    expect(request(withDetail(UPLOADED, "blNumber", " "))).toBeUndefined();
    expect(request(withHeader(UPLOADED, "freightUsd", null))).toBeUndefined();
  });
});

describe("the store with an uploaded invoice", () => {
  const read = extraction.data as Extraction;
  const code: HsCodeInfo = {
    code: "8517.62.30",
    description: "Router",
    rates: { cd: 10, sd: 0, vat: 0, ait: 5, rd: 0, at: 5 },
    ttiPct: 20,
  };

  test("loading one starts again: no code, no permit and no step of the last one", () => {
    actions.markDone("duty");
    actions.confirmHs("1", code);
    actions.markApplied("btrc-noc-radio", [1]);
    actions.loadInvoice(read, "mine.pdf");

    const s = getSnapshot();
    expect(s.hsPick).toEqual({});
    expect(s.permitAction).toEqual({});
    expect(s.permitGoods).toEqual({});
    expect(s.done).toMatchObject({ upload: true, extract: false, duty: false });
    expect(allHsConfirmed(s.hsPick, declarationOf(s.upload).classifications)).toBe(false);
    expect(resolveHs({ lineNo: 1 }, s.hsPick).confirmed).toBe(false);
  });

  test("a confirmed code falls when its line's description changes, and goes with its line", () => {
    actions.loadInvoice(read, "mine.pdf");
    actions.confirmHs("1", code);
    actions.confirmHs("2", code);
    actions.setLine(1, "quantity", 1100);
    expect(getSnapshot().hsPick).toEqual({ "1": code.code, "2": code.code });
    actions.setLine(1, "rawText", "Something else");
    expect(getSnapshot().hsPick).toEqual({ "2": code.code });
    actions.removeLine(2);
    expect(getSnapshot().hsPick).toEqual({});
    expect(getSnapshot().upload?.lines.map((l) => l.lineNo)).toEqual([1, 3, 4]);
  });

  test("a permit marked as on file does not pass to other goods", () => {
    const covering = (...lines: number[]) => [{ ...boe.permits[0], id: "btrc-noc-radio", lines }];
    const marks = () => getSnapshot().permitAction;
    actions.loadInvoice(read, "mine.pdf");
    actions.markApplied("btrc-noc-radio", [1]);
    actions.markApplied("ccie-irc", [1, 2, 3, 4]);

    actions.setLine(1, "quantity", 1100);
    actions.setLine(4, "rawText", "Something else");
    actions.recheckMarks(covering(1));
    expect(marks()).toEqual({ "btrc-noc-radio": "applied", "ccie-irc": "applied" });

    actions.markDone("permits");
    actions.setLine(1, "rawText", "Wi-Fi mesh extender");
    actions.markDone("permits");
    actions.recheckMarks(covering(1));
    expect(marks()).toEqual({ "ccie-irc": "applied" });
    expect(getSnapshot().done.permits).toBe(false);

    // Marked again, for the new goods: it stands until a second line needs the same permit.
    actions.markApplied("btrc-noc-radio", [1]);
    expect(parse(JSON.stringify(getSnapshot()))).toEqual(getSnapshot());
    actions.recheckMarks(covering(1));
    expect(marks()).toHaveProperty("btrc-noc-radio");
    actions.recheckMarks(covering(1, 2));
    expect(marks()).not.toHaveProperty("btrc-noc-radio");
    expect(getSnapshot().permitGoods).not.toHaveProperty("btrc-noc-radio");
  });

  test("a correction means the later steps must be walked again", () => {
    actions.loadInvoice(read, "mine.pdf");
    for (const key of DETAIL_KEYS) actions.setDetail(key, DETAILS[key]);
    for (const step of ["extract", "classify", "duty"] as const) actions.markDone(step);
    actions.setHeader("freightUsd", 1000);

    expect(getSnapshot().done).toMatchObject({ extract: true, classify: true, duty: false });
    actions.setDetail("blNumber", "");
    const { upload, done } = getSnapshot();
    expect(doneSteps(declarationOf(upload), done)).toMatchObject({ upload: true, extract: false, classify: true });
  });

  test("a reload brings back the declaration, without its page images", () => {
    actions.loadInvoice(read, "mine.pdf");
    actions.confirmHs("1", code);
    const stored = JSON.stringify(getSnapshot());

    expect(stored).not.toContain("data:image");
    expect(parse(stored)).toEqual(getSnapshot());
  });

  test("a stored invoice that cannot be read starts again, and never on the sample's lines", () => {
    actions.loadInvoice(read, "mine.pdf");
    actions.confirmHs("2", code);
    const broken = JSON.stringify({ ...getSnapshot(), upload: { key: "x" } });

    expect(parse(broken).upload).toBeNull();
    expect(parse(broken).hsPick).not.toHaveProperty("2", code.code);
    // A code whose wording was lost is dropped: only the sample can look one up.
    expect(parse(JSON.stringify({ ...getSnapshot(), hsInfo: {} })).hsPick).toEqual({});
  });

  test("deleting leaves nothing", () => {
    actions.loadInvoice(read, "mine.pdf");
    actions.reset();
    expect(getSnapshot().upload).toBeNull();
  });
});

test("the tax chart's axis suits consignments of any size", () => {
  expect(tickStep(3_000_000)).toBe(1_000_000);
  expect(tickStep(90_000)).toBe(50_000);
  expect(tickStep(80_000_000)).toBe(20_000_000);
});
