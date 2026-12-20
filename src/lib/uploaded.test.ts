import { describe, expect, test } from "vitest";
// Real answers of /v1/extract from the offline reader; see extract.test.ts.
import clean from "./api/__fixtures__/extract-clean.json";
import photo from "./api/__fixtures__/extract-photo.json";
import wrongTotal from "./api/__fixtures__/extract-wrong-total.json";
import type { Extraction, HeaderField, LineField } from "./api/extract";
import { DETAIL_FIELDS, DETAIL_GROUPS, DETAIL_KEYS, detailProblem, EMPTY_DETAILS, OPTIONAL_GROUPS } from "./shipment-details";
import {
  classifiable,
  fobSum,
  fromExtraction,
  isEdited,
  issuesOf,
  lineOfId,
  parseNumber,
  parseTyped,
  parseUploaded,
  problemsOf,
  shortNameOf,
  shown,
  taxMoney,
  unitCode,
  withDetail,
  withHeader,
  withLine,
  withNewLine,
  withoutLine,
  type Uploaded,
} from "./uploaded";

const load = (answer: { data: unknown }, name = "invoice.pdf") => fromExtraction(answer.data as Extraction, name, "k1");
const codes = (u: Uploaded) => issuesOf(u).map((i) => i.code);
const ids = (u: Uploaded) => problemsOf(u).map((p) => p.id);

describe("from the API's answer", () => {
  test("keeps every value, its place and no page image", () => {
    const u = load(clean);

    expect(u.lines).toHaveLength(4);
    expect(u.lines[0].cells.quantity).toMatchObject({ value: 1200, read: 1200 });
    expect(u.lines[0].cells.quantity.source?.page).toBe(1);
    expect(JSON.stringify(u)).not.toContain("data:image");
  });

  test("an untouched invoice has exactly the issues the API found", () => {
    for (const answer of [clean, photo]) expect(issuesOf(load(answer))).toEqual(answer.data.issues);
  });

  test("without the FOB total, checks the lines, freight and insurance against the CIF total", () => {
    const issues = issuesOf(load(wrongTotal));
    const added = issues.filter((i) => i.code === "cif-sum");

    expect(issues.filter((i) => i.code !== "cif-sum")).toEqual(wrongTotal.data.issues);
    expect(added).toEqual([
      {
        code: "cif-sum",
        severity: "error",
        message: "The lines, freight and insurance add up to 43,930.00, but the CIF total is 43,750.00.",
        lineNo: null,
        field: "cifTotalUsd",
      },
    ]);
  });

  test("says which reader stepped in", () => {
    const notice = { code: "backup-reader", severity: "warning", message: "Read by the backup.", lineNo: null, field: null };
    const u = load({ data: { ...clean.data, issues: [notice] } });

    expect(issuesOf(u)).toEqual([notice]);
  });

  test("numbers the lines itself when the printed numbers repeat, and says so", () => {
    const lines = clean.data.lines.map((l) => ({ ...l, lineNo: 7 }));
    const u = load({ data: { ...clean.data, lines } });

    expect(u.lines.map((l) => l.lineNo)).toEqual([1, 2, 3, 4]);
    expect(codes(u)).toEqual(["renumbered"]);
  });
});

describe("typed values", () => {
  test("numbers may have thousands commas; an ambiguous one is kept as text", () => {
    expect(parseNumber("1,234.50")).toBe(1234.5);
    expect(parseNumber("1.234,50")).toBeUndefined();
    expect(parseNumber("12,34")).toBeUndefined();
    expect(parseNumber("-4")).toBeUndefined();
    expect(parseTyped("fobTotalUsd", " 42,355.00 ")).toBe(42355);
    expect(parseTyped("fobTotalUsd", "about 40")).toBe("about 40");
    expect(parseTyped("countryOfOrigin", "cn")).toBe("CN");
    expect(parseTyped("rawText", "  ")).toBeNull();
  });

  test("amounts show their cents, and units lose their dots", () => {
    expect(shown("fobTotalUsd", 42355)).toBe("42355.00");
    expect(shown("unitPriceUsd", 0.1234)).toBe("0.1234");
    expect(shown("quantity", 1200)).toBe("1200");
    expect(shown("number", null)).toBe("");
    expect(unitCode("Pcs.")).toBe("PCS");
  });

  test("a line's short name comes from its own words", () => {
    expect(shortNameOf("USB-C wall charger 20W PD, UK plug", 3)).toBe("USB-C wall charger 20W PD");
    expect(shortNameOf("", 3)).toBe("Line 3");
    expect(shortNameOf("word ".repeat(20), 1).length).toBeLessThanOrEqual(41);
  });

  test("a value put back to what was read is no longer the agent's", () => {
    const changed = withHeader(load(clean), "freightUsd", 10);
    expect(isEdited(changed.header.freightUsd)).toBe(true);
    expect(isEdited(withHeader(changed, "freightUsd", 1860).header.freightUsd)).toBe(false);
  });
});

describe("sums, checked again after a correction", () => {
  test("flags a printed total that the lines do not add up to, and changes nothing", () => {
    const u = withHeader(load(wrongTotal), "fobTotalUsd", 42355);

    expect(issuesOf(u)[0]).toMatchObject({
      code: "fob-sum",
      message: "The lines add up to 42,535.00, but the FOB total is 42,355.00.",
    });
    expect(u.header.fobTotalUsd.value).toBe(42355);
    expect(fobSum(u)).toEqual({ printed: 42355, workedOut: 42535, agrees: false });
  });

  test("flags a line and a CIF total that stop adding up", () => {
    const u = withHeader(withLine(load(clean), 2, "quantity", 2000), "insuranceUsd", 200);

    expect(issuesOf(u).map((i) => i.message)).toEqual([
      "Line 2: 2000 x 6.2 is 12,400.00, but the document says 14,880.00.",
      "FOB, freight and insurance add up to 46,485.00, but the CIF total is 46,516.50.",
    ]);
  });

  test("drops a finding once its value is right, and flags a line entered twice", () => {
    const lines = withNewLine(load(clean));
    expect(codes(lines).filter((c) => c === "missing-field").length).toBeGreaterThan(0);
    const same = (["rawText", "quantity", "unitPriceUsd", "lineValueUsd"] as LineField[]).reduce(
      (u, f) => withLine(u, 5, f, u.lines[3].cells[f].value),
      lines,
    );
    expect(codes(same)).toContain("duplicate-line");
    expect(issuesOf(withoutLine(same, 5))).toEqual([]);
  });

  test("net weight above gross is checked again, and a value found in another column stands until changed", () => {
    const flagged = (code: string, lineNo: number, field: LineField) => ({
      code,
      severity: "warning" as const,
      message: "From the API.",
      lineNo,
      field,
    });
    const x = structuredClone(clean.data) as Extraction;
    x.issues = [...x.issues, flagged("net-over-gross", 1, "netKg"), flagged("wrong-column", 2, "quantity")];
    const read = fromExtraction(x, "invoice.pdf", "k1");
    expect(codes(read)).toEqual(["wrong-column"]);

    const net = read.lines[0].cells.grossKg.value as number;
    const swapped = withLine(read, 1, "netKg", net + 1);
    expect(issuesOf(swapped).find((i) => i.code === "net-over-gross")).toMatchObject({
      lineNo: 1,
      field: "netKg",
      message: `Line 1: the net weight ${net + 1} kg is more than the gross weight ${net} kg. Check they are not swapped.`,
    });
    expect(codes(withLine(swapped, 1, "netKg", net))).toEqual(["wrong-column"]);

    const quantity = read.lines[1].cells.quantity.value;
    expect(codes(withLine(read, 2, "quantity", quantity))).toEqual(["wrong-column"]);
    const corrected = withLine(read, 2, "quantity", 1);
    expect(codes(corrected)).not.toContain("wrong-column");
    expect(codes(withoutLine(read, 2))).not.toContain("wrong-column");
    // Stored by an older version of the site, which kept the API's own net-over-gross.
    expect(codes({ ...read, notices: [...read.notices, flagged("net-over-gross", 1, "netKg")] })).toEqual(["wrong-column"]);
  });

  test("an invoice in another currency is flagged", () => {
    const u = withHeader(load(clean), "currency", "EUR");
    expect(codes(u)).toContain("currency-not-usd");
    expect(ids(u)[0]).toBe("f-invoice-currency");
  });
});

describe("what the Bill of Entry still needs", () => {
  test("every required shipment detail, and nothing the invoice already gives", () => {
    const needed = DETAIL_KEYS.filter((k) => DETAIL_FIELDS[k].needed).map((k) => `f-details-${k}`);
    expect(ids(load(clean))).toEqual(needed);
    expect(problemsOf(load(clean)).every((p) => p.kind === "missing")).toBe(true);
  });

  test("the fields the reader missed, named by line", () => {
    const u = load(wrongTotal);
    expect(ids(u)).toEqual(
      expect.arrayContaining(["f-invoice-number", "f-invoice-incoterm", "f-line-1-netKg", "f-line-4-cartons"]),
    );
    // Printed or not, the unit price and the FOB total are not asked for: the form has no box for them.
    expect(ids(u)).not.toContain("f-line-1-unitPriceUsd");
    expect(ids(u)).not.toContain("f-invoice-fobTotalUsd");
    expect(lineOfId("f-line-12-netKg")).toBe(12);
    expect(lineOfId("f-invoice-number")).toBeUndefined();
  });

  test("lines, when none were read", () => {
    const u = load(photo);
    expect(ids(u)).toContain("f-lines");
    expect(classifiable(u)).toBe(false);
    expect(classifiable(load(clean))).toBe(true);
  });

  test("values the API would refuse are caught here, with how to correct them", () => {
    const wrong: [HeaderField, string | number][] = [
      ["date", "5 Nov"],
      ["incoterm", "C&F"],
      ["freightUsd", "free"],
      ["insuranceUsd", 1.234],
    ];
    const u = wrong.reduce((acc, [f, v]) => withHeader(acc, f, v), load(clean));
    const found = problemsOf(u).filter((p) => p.kind === "invalid");
    expect(found.map((p) => p.id)).toEqual(wrong.map(([f]) => `f-invoice-${f}`));

    const line = (f: LineField, v: string | number) => problemsOf(withLine(load(clean), 1, f, v)).map((p) => p.id);
    for (const [f, v] of [
      ["quantity", 0],
      ["unit", "PIECES OF"],
      ["lineValueUsd", 0],
      ["countryOfOrigin", "CHINA"],
      ["netKg", 1.2345],
      ["cartons", 2.5],
    ] as const) {
      expect(line(f, v)).toContain(`f-line-1-${f}`);
    }
  });
});

describe("shipment details", () => {
  const check = (key: keyof typeof DETAIL_FIELDS, value: string) => detailProblem(key, { ...EMPTY_DETAILS, [key]: value });

  test("every field is in the form once", () => {
    const placed = [...DETAIL_GROUPS, ...OPTIONAL_GROUPS].flatMap((g) => g.keys);
    expect([...placed].sort()).toEqual([...DETAIL_KEYS].sort());
    // Nothing required is hidden under "More boxes".
    expect(OPTIONAL_GROUPS.flatMap((g) => g.keys).filter((k) => DETAIL_FIELDS[k].needed)).toEqual([]);
  });

  test("follow the API's own limits", () => {
    expect(check("importerBin", "000-123456-0101")).toBeUndefined();
    expect(check("importerBin", "12345")?.kind).toBe("invalid");
    expect(check("exchangeRate", "121.5")).toBeUndefined();
    expect(check("exchangeRate", "0")?.kind).toBe("invalid");
    expect(check("officeCode", "30")?.kind).toBe("invalid");
    expect(check("packages", "1.5")?.kind).toBe("invalid");
    expect(check("exporterCountry", "China")?.kind).toBe("invalid");
    expect(check("cpc", "4000000")).toBeUndefined();
    expect(check("transportMode", "boat")?.kind).toBe("invalid");
    expect(check("containers", "ABCU 123456 7, ABCU 765432 1")).toBeUndefined();
  });

  test("a letter of credit is optional, but not half of one", () => {
    expect(detailProblem("lcNumber", EMPTY_DETAILS)).toBeUndefined();
    expect(detailProblem("lcAmount", { ...EMPTY_DETAILS, lcNumber: "LC-1" })?.kind).toBe("missing");
  });
});

describe("taxMoney", () => {
  test("names what taxes in taka still need", () => {
    expect(taxMoney(load(clean))).toEqual({ needs: ["the exchange rate"] });
    expect(taxMoney(withDetail(load(clean), "exchangeRate", "121.50"))).toEqual({
      exchangeRate: 121.5,
      freightUsd: 1860,
      insuranceUsd: 231.5,
    });
  });
});

describe("parseUploaded", () => {
  test("brings back what was stored, and nothing else", () => {
    const u = withDetail(withHeader(load(clean), "number", "X-1"), "importerName", "Own Co");
    expect(parseUploaded(JSON.parse(JSON.stringify(u)))).toEqual(u);
    expect(parseUploaded({ ...u, lines: [{ lineNo: 1 }] })).toBeNull();
    expect(parseUploaded(null)).toBeNull();
  });
});
