import { describe, expect, test } from "vitest";
import { DEFAULT_HS_PICK } from "@/lib/declaration";
import { lineItems } from "@/lib/sample-data";
import { boeRequest, HELD_DOCUMENTS, isBoeResponse, onFileIds, toLiveBoe, type BoeResponse } from "./boe";
// The API's real answer to boeRequest(DEFAULT_HS_PICK, {}, …). Regenerate it from a running
// backend when the response shape changes (see boe.contract.test.ts).
import fixture from "./__fixtures__/boe-sample-response.json";

const KNOWN = new Set(["btrc-noc-radio", "btrc-enlistment", "bsti-led-lamp", "btrc-noc-bluetooth"]);

describe("boeRequest", () => {
  test("sends every invoice line with the agent's code, or the top suggestion unconfirmed", () => {
    const body = boeRequest({ ...DEFAULT_HS_PICK }, {}, KNOWN);

    expect(body.lines).toHaveLength(lineItems.length);
    const byLine = Object.fromEntries(body.lines.map((l) => [l.lineNo, l]));
    expect(byLine[1]).toMatchObject({ hsCode: "8517.62.30", hsConfirmed: true, fobUsd: 17100, packages: 60 });
    expect(byLine[1].marks).toBe("DDL/CTG C/NO. 1-60");
    // The LED line starts unconfirmed: it goes at its top suggestion, and its tax is provisional.
    expect(byLine[3]).toMatchObject({ hsCode: "8539.52.00", hsConfirmed: false });
  });

  test("an agent's pick replaces the preset code", () => {
    const body = boeRequest({ ...DEFAULT_HS_PICK, "3": "9405.11.00" }, {}, KNOWN);

    expect(body.lines[2]).toMatchObject({ hsCode: "9405.11.00", hsConfirmed: true });
  });

  test("sends a picked code the sample does not have, confirmed", () => {
    const body = boeRequest({ ...DEFAULT_HS_PICK, "1": "8517.62.60" }, {}, KNOWN);

    expect(body.lines[0]).toMatchObject({ hsCode: "8517.62.60", hsConfirmed: true });
  });

  test("sends the API's own top suggestion for an unconfirmed line, and none where it had none", () => {
    const codes = (suggested: Record<string, string | undefined>) =>
      boeRequest({ ...DEFAULT_HS_PICK }, {}, KNOWN, suggested).lines[2];

    expect(codes({ "3": "8539.51.00" })).toMatchObject({ hsCode: "8539.51.00", hsConfirmed: false });
    expect(codes({})).toMatchObject({ hsCode: null, hsConfirmed: false });
  });

  test("carries the consignment's own figures", () => {
    const body = boeRequest({}, {}, KNOWN) as Record<string, Record<string, unknown>>;

    expect(body.invoice).toMatchObject({ incoterm: "CIF", freightUsd: 1640, insuranceUsd: 84, cifTotalUsd: 70684 });
    expect(body.transport).toMatchObject({ mode: "sea", packages: 260, containers: ["SMPU 418273 3"] });
    expect(body.exchangeRate).toMatchObject({ usdBdt: 124.75, isCustomsRate: false });
  });
});

describe("onFileIds", () => {
  test("adds received permits to the importer's own documents, under the API's ids", () => {
    const ids = onFileIds({ "btrc-noc-router": "applied", "bsti-led": "applied", "btrc-enlistment": undefined }, KNOWN, HELD_DOCUMENTS);

    expect(ids).toEqual(["bank-lc-lca", "bsti-led-lamp", "btrc-enlistment", "btrc-noc-radio", "ccie-irc"]);
  });

  test("leaves out ids the API does not know, such as a confirmed 'none found' note", () => {
    expect(onFileIds({ "none-found": "applied", "none-battery-charger": "applied" }, KNOWN, HELD_DOCUMENTS)).toEqual([
      "bank-lc-lca",
      "bsti-led-lamp",
      "btrc-enlistment",
      "ccie-irc",
    ]);
  });
});

describe("toLiveBoe", () => {
  const live = toLiveBoe(fixture as BoeResponse);

  test("keeps the API's figures", () => {
    expect(live.totalTax).toBe(4_095_437);
    expect(live.draft.items.map((i) => i.taxTotal)).toEqual([447205, 1128489, 514460, 608334, 454326, 942623]);
    expect(live.provisional).toBe(true);
    expect(live.readyToFile).toBe(false);
    expect(live.rulesChecked).toBe(24);
  });

  test("fits the screens' types: no nulls where they expect a field to be absent", () => {
    const empty = live.draft.general.find((f) => f.box === "48");
    expect(empty).toEqual({ box: "48", label: "Account Current No", value: "", verified: true });
    expect(live.draft.general.find((f) => f.box === "8")?.parts).toEqual([{ label: "BIN:", value: "0012345670101" }]);
    expect(live.checks.every((c) => c.source !== null)).toBe(true);
    expect(live.permits.every((p) => p.clpCodeNote !== null)).toBe(true);
  });

  test("passes on the checks and permits in the API's order", () => {
    expect(live.checks.map((c) => c.result).slice(0, 2)).toEqual(["fail", "confirm"]);
    const noc = live.permits.find((p) => p.id === "btrc-noc-radio");
    expect(noc).toMatchObject({ status: "missing", confidence: "required", lines: [1], agencyShort: "BTRC" });
  });

  test("a line with no tax counts 0 towards the total and carries the reason", () => {
    const response = structuredClone(fixture) as BoeResponse;
    response.draft.items[4] = { ...response.draft.items[4], taxes: [], taxTotal: null, noTaxReason: "No HS code yet" };

    const withGap = toLiveBoe(response);

    expect(withGap.draft.items[4].taxTotal).toBe(0);
    expect(withGap.draft.items[4].noTaxReason).toBe("No HS code yet");
    expect(withGap.draft.items[3].noTaxReason).toBeUndefined();
  });

  test("a line with no tax and no reason still reads as having no tax, not a tax of zero", () => {
    const response = structuredClone(fixture) as BoeResponse;
    response.draft.items[4] = { ...response.draft.items[4], taxes: [], taxTotal: null, noTaxReason: null };

    expect(toLiveBoe(response).draft.items[4].noTaxReason).toBe("The ClearPath API gave no reason");
  });

  test("each line keeps the code it was taxed at, which Box 33 leaves blank until confirmed", () => {
    expect(live.draft.items[2].hsCode).toBe("8539.52.00");
  });
});

describe("isBoeResponse", () => {
  test("accepts the API's answer", () => {
    expect(isBoeResponse(fixture)).toBe(true);
  });

  test("accepts a line with no tax, and refuses one whose taxes are incomplete", () => {
    const [first, ...rest] = fixture.draft.items;
    const withFirst = (item: object) => ({ ...fixture, draft: { ...fixture.draft, items: [{ ...first, ...item }, ...rest] } });

    expect(isBoeResponse(withFirst({ taxes: [], taxTotal: null, noTaxReason: "No HS code yet" }))).toBe(true);
    expect(isBoeResponse(withFirst({ taxes: first.taxes.slice(1) }))).toBe(false);
    expect(isBoeResponse(withFirst({ taxes: first.taxes.map((t) => ({ ...t, amount: "220842" })) }))).toBe(false);
    expect(isBoeResponse(withFirst({ taxTotal: null }))).toBe(false);
    expect(isBoeResponse(withFirst({ boxes: first.boxes.filter((b) => b.box !== "42") }))).toBe(false);
  });

  test("refuses an answer missing what the screens read", () => {
    const broken = [
      { ...fixture, draft: { ...fixture.draft, items: [] } },
      { ...fixture, draft: { ...fixture.draft, general: fixture.draft.general.filter((b) => b.box !== "23") } },
      null,
      [],
      { ...fixture, draft: { ...fixture.draft, items: undefined } },
      { ...fixture, draft: { ...fixture.draft, items: [{ ...fixture.draft.items[0], boxes: "x" }] } },
      { ...fixture, permits: { ...fixture.permits, checks: null } },
      { ...fixture, totalTaxBdt: "4095437" },
      { ...fixture, readyToFile: undefined },
    ];

    for (const answer of broken) expect(isBoeResponse(answer)).toBe(false);
  });
});
