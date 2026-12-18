// POST /v1/extract: one commercial invoice in, its fields with their places on the page out.

import { ApiError, postForm } from "@/lib/api/client";
import type { SourceRef } from "@/lib/sample-data";

export const EXTRACT_PATH = "/v1/extract";
/** The API's own limits (backend/app/extract/document.py). */
export const MAX_FILE_MB = 10;
export const MAX_PAGES = 10;
/** An AI reader may take a minute, and the offline reader then takes over. */
const TIMEOUT_MS = 120_000;

export const HEADER_FIELDS = [
  "number",
  "date",
  "incoterm",
  "namedPlace",
  "currency",
  "fobTotalUsd",
  "freightUsd",
  "insuranceUsd",
  "cifTotalUsd",
] as const;
export const LINE_FIELDS = [
  "rawText",
  "quantity",
  "unit",
  "unitPriceUsd",
  "lineValueUsd",
  "countryOfOrigin",
  "netKg",
  "grossKg",
  "cartons",
  "cartonNos",
] as const;
export type HeaderField = (typeof HEADER_FIELDS)[number];
export type LineField = (typeof LINE_FIELDS)[number];

/** value null: not printed, or not read. source null with a value: not found on the page. */
export type ExtractedField = { value: string | number | null; source: SourceRef | null };
export type ExtractedPage = { page: number; width: number; height: number; image: string };
export type Issue = {
  code: string;
  severity: "error" | "warning";
  message: string;
  lineNo: number | null;
  field: string | null;
};
export type Reader = "claude" | "openai" | "local";
export type Extraction = {
  reader: Reader;
  pages: ExtractedPage[];
  header: Record<HeaderField, ExtractedField>;
  lines: (Record<LineField, ExtractedField> & { lineNo: number; row: number })[];
  issues: Issue[];
};

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export function isSource(v: unknown): v is SourceRef {
  if (!isObject(v) || !isNumber(v.page) || !isNumber(v.row) || !isObject(v.bbox)) return false;
  const { bbox } = v;
  return ["x", "y", "w", "h"].every((k) => isNumber(bbox[k]));
}

export const isValue = (v: unknown): v is string | number | null => v === null || typeof v === "string" || isNumber(v);

const isField = (v: unknown): boolean => isObject(v) && isValue(v.value) && (v.source === null || isSource(v.source));

export function isIssue(v: unknown): v is Issue {
  return (
    isObject(v) &&
    typeof v.code === "string" &&
    (v.severity === "error" || v.severity === "warning") &&
    typeof v.message === "string" &&
    (v.lineNo === null || isNumber(v.lineNo)) &&
    (v.field === null || typeof v.field === "string")
  );
}

export const isReader = (v: unknown): v is Reader => v === "claude" || v === "openai" || v === "local";

/** The answer's shape, so that a newer or broken API fails here and not while a screen is drawn. */
export function isExtraction(v: unknown): v is Extraction {
  if (!isObject(v) || !isReader(v.reader) || !isObject(v.header)) return false;
  const { header, pages, lines, issues } = v;
  return (
    HEADER_FIELDS.every((f) => isField(header[f])) &&
    Array.isArray(pages) &&
    pages.every(
      (p) =>
        isObject(p) &&
        [p.page, p.width, p.height].every(isNumber) &&
        // Only a picture's own bytes: never an address the page would fetch.
        typeof p.image === "string" &&
        p.image.startsWith("data:image/"),
    ) &&
    Array.isArray(lines) &&
    lines.every((l) => isObject(l) && isNumber(l.lineNo) && isNumber(l.row) && LINE_FIELDS.every((f) => isField(l[f]))) &&
    Array.isArray(issues) &&
    issues.every(isIssue)
  );
}

/** Why a file cannot be sent at all. Its type is left to the API, which looks inside it. */
export function refusedFile(file: Pick<File, "name" | "size">): string | undefined {
  if (file.size === 0) return `“${file.name}” is empty.`;
  // Over this, the server may hang up mid-upload, and the browser could not say why.
  if (file.size > MAX_FILE_MB * 1024 * 1024) return `“${file.name}” is larger than ${MAX_FILE_MB} MB.`;
  return undefined;
}

/** Whether the same file could be read on a second try: not when the file itself was refused. */
export function worthRetrying(error: unknown): boolean {
  return !(error instanceof ApiError && [400, 413, 415, 422].includes(error.status ?? 0));
}

/** Read one invoice. Every failure is an ApiError with a sentence for the screen. */
export async function fetchExtraction(base: string, file: File, signal?: AbortSignal): Promise<Extraction> {
  const refused = refusedFile(file);
  if (refused) throw new ApiError(refused, 400);
  const form = new FormData();
  form.append("file", file, file.name);
  const data = await postForm<unknown>(base, EXTRACT_PATH, form, signal, TIMEOUT_MS);
  if (!isExtraction(data)) throw new ApiError("The ClearPath API answered in an unexpected format.");
  return data;
}
