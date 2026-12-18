import { afterEach, describe, expect, test, vi } from "vitest";
import { ApiError } from "./client";
import { fetchExtraction, isExtraction, refusedFile, worthRetrying } from "./extract";
// Real answers of /v1/extract (the offline reader, on backend/eval/documents), with each page
// image replaced by one pixel.
import clean from "./__fixtures__/extract-clean.json";
import photo from "./__fixtures__/extract-photo.json";

const BASE = "http://api.test";
const invoice = new File(["%PDF-1.7"], "invoice.pdf", { type: "application/pdf" });

function answer(body: unknown, status = 200) {
  return vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify(body), { status }));
}

afterEach(() => vi.restoreAllMocks());

describe("isExtraction", () => {
  test("takes the API's real answers", () => {
    expect(isExtraction(clean.data)).toBe(true);
    expect(isExtraction(photo.data)).toBe(true);
  });

  test("refuses an answer with a field missing, or an image that is an address", () => {
    expect(isExtraction({ ...clean.data, header: {} })).toBe(false);
    expect(isExtraction({ ...clean.data, reader: "someone" })).toBe(false);
    expect(isExtraction({ ...clean.data, pages: [{ ...clean.data.pages[0], image: "https://x.test/a.png" }] })).toBe(false);
    expect(isExtraction(null)).toBe(false);
  });
});

describe("refusedFile", () => {
  test("stops an empty or too large file before it is sent", () => {
    expect(refusedFile({ name: "a.pdf", size: 10 * 1024 * 1024 })).toBeUndefined();
    expect(refusedFile({ name: "a.pdf", size: 10 * 1024 * 1024 + 1 })).toBe("“a.pdf” is larger than 10 MB.");
    expect(refusedFile({ name: "a.pdf", size: 0 })).toBe("“a.pdf” is empty.");
  });
});

describe("worthRetrying", () => {
  test("not for a file the API will refuse again", () => {
    for (const status of [413, 415, 422]) expect(worthRetrying(new ApiError("No.", status))).toBe(false);
    expect(worthRetrying(new ApiError("No.", 400))).toBe(false);
  });

  test("for a busy, stopped or failing API", () => {
    for (const status of [undefined, 429, 500, 503]) expect(worthRetrying(new ApiError("No.", status))).toBe(true);
  });
});

describe("fetchExtraction", () => {
  test("posts the file as a form and returns the answer", async () => {
    const fetched = answer(clean);

    await expect(fetchExtraction(BASE, invoice)).resolves.toEqual(clean.data);

    const [url, init] = fetched.mock.calls[0];
    expect(url).toBe("http://api.test/v1/extract");
    expect(((init?.body as FormData).get("file") as File).name).toBe("invoice.pdf");
    // The browser must write this header itself: only it knows the form's boundary.
    expect(init?.headers).toBeUndefined();
  });

  test("passes on the API's own message", async () => {
    answer({ success: false, data: null, error: "“notes.txt” is not a PDF, PNG or JPEG. Upload one of those." }, 415);

    await expect(fetchExtraction(BASE, invoice)).rejects.toEqual(
      new ApiError("“notes.txt” is not a PDF, PNG or JPEG. Upload one of those.", 415),
    );
  });

  test("sends nothing when the file is too large, and refuses an answer it cannot read", async () => {
    const fetched = answer({ success: true, data: { pages: [] }, error: null });

    await expect(fetchExtraction(BASE, new File([], "empty.pdf"))).rejects.toThrow("“empty.pdf” is empty.");
    expect(fetched).not.toHaveBeenCalled();
    await expect(fetchExtraction(BASE, invoice)).rejects.toThrow("unexpected format");
  });
});
