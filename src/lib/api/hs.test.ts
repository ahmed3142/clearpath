import { afterEach, describe, expect, test, vi } from "vitest";
import { SAMPLE_DECLARATION } from "@/lib/current-declaration";
import { consignment, lineItems } from "@/lib/sample-data";
import { ApiError } from "./client";
import {
  dutyRequest,
  fetchCode,
  fetchSuggestions,
  hsConsignment,
  isDutyResponse,
  isSuggestResponse,
  isTariffLine,
  normaliseHsCode,
  suggestRequest,
} from "./hs";
// The API's real answers for the sample invoice: its top 3 codes per line, and the duty at
// each line's first code. Regenerate them from a running backend when the shape changes.
import duty from "./__fixtures__/duty-top-suggestions-response.json";
import suggest from "./__fixtures__/hs-suggest-sample-response.json";

const invoice = hsConsignment(SAMPLE_DECLARATION);
const ZERO = { cd: 0, sd: 0, vat: 0, ait: 0, rd: 0, at: 0 };
const MANUAL = "Customs duty is BDT 3000 per MT, not a percentage. Work out this line's tax by hand.";

type Sent = { path: string; body?: { lines: { lineNo: number; hsCode: string; rates?: object }[] } };

/** Answers each path from a function, and records what was sent. */
function api(answers: Record<string, (body: Sent["body"]) => unknown>) {
  const sent: Sent[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(async (url: string, init: RequestInit) => {
      const path = new URL(url).pathname;
      const body = init.body ? JSON.parse(init.body as string) : undefined;
      sent.push({ path, body });
      const data = answers[path]?.(body);
      return data instanceof ApiError
        ? new Response(JSON.stringify({ success: false, data: null, error: data.message }), { status: data.status })
        : new Response(JSON.stringify({ success: true, data, error: null }));
    }),
  );
  return sent;
}

/** A duty answer that taxes every line 1,000 taka per rank of its code in the fixture. */
function dutyAnswer(body: Sent["body"]) {
  return {
    ...duty,
    lines: body!.lines.map((l) => ({ ...duty.lines[0], lineNo: l.lineNo, hsCode: l.hsCode, totalTax: l.rates ? 0 : 1000 + l.lineNo })),
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("suggestRequest", () => {
  test("sends each line's invoice text as printed", () => {
    expect(suggestRequest(invoice.lines)).toEqual({
      limit: 3,
      lines: lineItems.map((l) => ({ lineNo: l.lineNo, description: l.rawText })),
    });
  });

  test("leaves out a line with no text and cuts one past the API's limit", () => {
    const lines = [
      { lineNo: 1, rawText: "  ", lineValueUsd: 1 },
      { lineNo: 2, rawText: "x".repeat(900), lineValueUsd: 1 },
    ];
    const sent = suggestRequest(lines).lines;
    expect(sent.map((l) => [l.lineNo, l.description.length])).toEqual([[2, 500]]);
  });
});

describe("dutyRequest", () => {
  test("prices the codes against the whole invoice, so freight is split as on the Bill of Entry", () => {
    const body = dutyRequest(invoice, { 1: "8517.62.50", 2: "8518.30.00" })!;

    expect(body).toMatchObject({ exchangeRate: 124.75, freightUsd: 1640, insuranceUsd: 84 });
    expect(body.lines).toHaveLength(lineItems.length);
    expect(body.lines[0]).toEqual({ lineNo: 1, hsCode: "8517.62.50", fobUsd: 17100 });
    // A line with nothing to price keeps its value in the split, at given rates of 0.
    expect(body.lines[2]).toEqual({ lineNo: 3, hsCode: "8517.62.50", fobUsd: 6200, rates: ZERO });
  });

  test("is nothing when no line has a code to price", () => {
    expect(dutyRequest(invoice, {})).toBeUndefined();
  });
});

describe("fetchSuggestions", () => {
  test("gives each line its top 3 with wording, reason, total tax and the tax in taka", async () => {
    const sent = api({ "/v1/hs/suggest": () => suggest, "/v1/duty/calculate": () => duty });

    const { byLine, taxError } = await fetchSuggestions("https://api.test", invoice);

    expect(taxError).toBeUndefined();
    expect(sent.filter((s) => s.path === "/v1/duty/calculate")).toHaveLength(3);
    const top = byLine[1][0];
    expect(top).toMatchObject({ code: "8517.62.50", ttiPct: 39.75, taxBdt: 877848 });
    expect(top.description).toContain("access point");
    expect(top.reason).toContain("ranks it #1 by meaning");
    // The model's score orders the codes. It is dropped here, so no screen can show it.
    expect(JSON.stringify(byLine)).not.toContain("odelScore");
  });

  test("takes a code's tax only from an answer about that code", async () => {
    api({ "/v1/hs/suggest": () => suggest, "/v1/duty/calculate": () => duty });

    const { byLine } = await fetchSuggestions("https://api.test", invoice);

    // Every answer is the fixture's, for the first codes, so the second code has no tax.
    expect(byLine[1][1].taxBdt).toBeUndefined();
  });

  test("a code with duty in taka has no percentage, keeps its reason and does not stop the others", async () => {
    const manual = structuredClone(suggest) as Record<string, unknown> & typeof suggest;
    Object.assign(manual.lines[0].candidates[0], { rates: null, ttiPct: null, manualReason: MANUAL });
    const sent = api({ "/v1/hs/suggest": () => manual, "/v1/duty/calculate": dutyAnswer });

    const { byLine } = await fetchSuggestions("https://api.test", invoice);

    expect(byLine[1][0]).toMatchObject({ rates: null, ttiPct: null, manualReason: MANUAL });
    expect(byLine[1][0].taxBdt).toBeUndefined();
    expect(byLine[2][0].taxBdt).toBe(1002);
    expect(sent[1].body?.lines[0].rates).toEqual(ZERO);
  });

  test("keeps the codes when only the duty call fails, and says why the taka is missing", async () => {
    api({ "/v1/hs/suggest": () => suggest, "/v1/duty/calculate": () => new ApiError("Too busy", 503) });

    const { byLine, taxError } = await fetchSuggestions("https://api.test", invoice);

    expect(byLine[1]).toHaveLength(3);
    expect(taxError).toBe("Too busy");
  });

  test("refuses an answer in another shape", async () => {
    api({ "/v1/hs/suggest": () => ({ lines: [{ lineNo: 1 }] }) });

    await expect(fetchSuggestions("https://api.test", invoice)).rejects.toThrow("unexpected format");
  });
});

describe("fetchCode", () => {
  const line = {
    code: "8517.62.90",
    description: "Other",
    rates: ZERO,
    ttiPct: 64.25,
    manualReason: null,
    valuationNote: null,
  };

  test("looks the agent's own code up and prices it for that line only", async () => {
    const sent = api({ "/v1/tariff/8517.62.90": () => line, "/v1/duty/calculate": dutyAnswer });

    const found = await fetchCode("https://api.test", invoice, 3, "8517.62.90");

    expect(found).toMatchObject({ code: "8517.62.90", ttiPct: 64.25, taxBdt: 1003 });
    expect(sent[1].body?.lines.filter((l) => !l.rates).map((l) => l.lineNo)).toEqual([3]);
  });

  test("asks for no duty on a code taxed by hand", async () => {
    const sent = api({
      "/v1/tariff/1701.14.00": () => ({ ...line, code: "1701.14.00", rates: null, ttiPct: null, manualReason: MANUAL }),
    });

    await expect(fetchCode("https://api.test", invoice, 1, "1701.14.00")).resolves.toMatchObject({
      ttiPct: null,
      manualReason: MANUAL,
    });
    expect(sent).toHaveLength(1);
  });

  test("passes on the API's word that a code is not in the tariff", async () => {
    api({ "/v1/tariff/1111.11.11": () => new ApiError("HS 1111.11.11 is not in the 2026-27 tariff", 404) });

    await expect(fetchCode("https://api.test", invoice, 1, "1111.11.11")).rejects.toMatchObject({
      message: "HS 1111.11.11 is not in the 2026-27 tariff",
      status: 404,
    });
  });

  test("refuses an answer about another code", async () => {
    api({ "/v1/tariff/8518.30.00": () => line });

    await expect(fetchCode("https://api.test", invoice, 1, "8518.30.00")).rejects.toThrow("unexpected format");
  });
});

describe("normaliseHsCode", () => {
  test("takes 8 digits however they are spaced, and nothing else", () => {
    for (const typed of ["85176230", "8517.62.30", " 8517 62 30 ", "8517-6230"]) {
      expect(normaliseHsCode(typed)).toBe("8517.62.30");
    }
    for (const typed of ["", "8517.62", "851762301", "router", "8517623O"]) {
      expect(normaliseHsCode(typed)).toBeUndefined();
    }
  });
});

describe("shape checks", () => {
  test("accept the API's answers", () => {
    expect(isSuggestResponse(suggest)).toBe(true);
    expect(isDutyResponse(duty)).toBe(true);
  });

  test("refuse what the screens cannot show", () => {
    const withFirst = (change: object) => ({
      ...suggest,
      lines: [{ lineNo: 1, candidates: [{ ...suggest.lines[0].candidates[0], ...change }] }],
    });
    const broken = [
      null,
      { lines: "x" },
      withFirst({ code: "85176250" }),
      withFirst({ reason: undefined }),
      withFirst({ rates: { cd: 10 } }),
      // No percentage and no reason why: the screen would have nothing to say.
      withFirst({ rates: null, ttiPct: null, manualReason: null }),
    ];
    for (const answer of broken) expect(isSuggestResponse(answer)).toBe(false);
    expect(isDutyResponse({ lines: [{ lineNo: 1, hsCode: "8517.62.50", totalTax: "877848" }] })).toBe(false);
    expect(isTariffLine({ code: "8517.62.50" })).toBe(false);
  });
});

test("the invoice's money comes from the consignment", () => {
  expect(invoice.money?.exchangeRate).toBe(consignment.exchangeRate.usdBdt);
});
