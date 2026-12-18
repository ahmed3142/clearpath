// Which declaration is on screen: the sample consignment, or the invoice the agent uploaded.
// Every screen asks this module for its lines and names, so nothing of the sample can reach
// an uploaded declaration. Read it with useDemo().declaration.

import type { ClassifiedLine } from "./declaration";
import type { StepSlug } from "./steps";
import { consignment, hsCandidates, lineItems, permits, type PermitCheck } from "./sample-data";
import { num, problemsOf, shortNameOf, text, type Problem, type Uploaded } from "./uploaded";

/** An invoice line as every step reads it. A value that is absent was not read or entered. */
export type DeclarationLine = {
  lineNo: number;
  shortName: string;
  rawText: string;
  unit: string;
  quantity?: number;
  lineValueUsd?: number;
  /** The sample's line value with its share of freight and insurance. */
  cifUsd?: number;
  /** The line's row in the invoice's table. */
  row?: number;
};

type Common = {
  /** Changes with the declaration, so no result worked out for one is shown for another. */
  key: string;
  /** What the declaration is called on screen. */
  id: string;
  invoiceNumber: string;
  lines: readonly DeclarationLine[];
  classifications: readonly ClassifiedLine[];
};
export type SampleDeclaration = Common & { kind: "sample" };
export type UploadedDeclaration = Common & {
  kind: "upload";
  upload: Uploaded;
  /** What the Bill of Entry still needs. Empty once it can be drafted. */
  problems: readonly Problem[];
};
export type CurrentDeclaration = SampleDeclaration | UploadedDeclaration;

export const SAMPLE_DECLARATION: SampleDeclaration = {
  kind: "sample",
  key: "sample",
  id: consignment.id,
  invoiceNumber: consignment.invoice.number,
  lines: lineItems.map((l) => ({
    lineNo: l.lineNo,
    shortName: l.shortName,
    rawText: l.rawText,
    unit: l.unit,
    quantity: l.quantity,
    lineValueUsd: l.lineValueUsd,
    cifUsd: l.cifUsd,
    row: l.invoiceSource.row,
  })),
  classifications: hsCandidates,
};

export function declarationOf(upload: Uploaded | null): CurrentDeclaration {
  if (upload === null) return SAMPLE_DECLARATION;
  const invoiceNumber = text(upload.header.number);
  return {
    kind: "upload",
    key: upload.key,
    id: upload.details.agentReference.trim() || (invoiceNumber && `Invoice ${invoiceNumber}`) || upload.fileName,
    invoiceNumber,
    lines: upload.lines.map((l) => {
      const rawText = text(l.cells.rawText);
      return {
        lineNo: l.lineNo,
        shortName: shortNameOf(rawText, l.lineNo),
        rawText,
        unit: text(l.cells.unit),
        quantity: num(l.cells.quantity),
        lineValueUsd: num(l.cells.lineValueUsd),
        row: l.row,
      };
    }),
    // No candidates and no preset codes: only the API suggests, and only the agent confirms.
    classifications: upload.lines.map((l) => ({ lineNo: l.lineNo })),
    upload,
    problems: problemsOf(upload),
  };
}

export function lineOf(declaration: CurrentDeclaration, lineNo: number): DeclarationLine | undefined {
  return declaration.lines.find((l) => l.lineNo === lineNo);
}

export function lineName(declaration: CurrentDeclaration, lineNo: number): string {
  return lineOf(declaration, lineNo)?.shortName ?? `Line ${lineNo}`;
}

/**
 * The steps that count as done. An uploaded declaration with details missing has no draft, so
 * no step that needs one is done, whatever was walked before.
 */
export function doneSteps(
  declaration: CurrentDeclaration,
  done: Readonly<Record<StepSlug, boolean>>,
): Readonly<Record<StepSlug, boolean>> {
  if (declaration.kind === "sample" || declaration.problems.length === 0) return done;
  return { ...done, extract: false, duty: false, permits: false, "bill-of-entry": false };
}

/** The permit checks to show: the API's, else the sample's own. None for an uploaded invoice. */
export function permitsOf(
  declaration: CurrentDeclaration,
  boe: { permits: readonly PermitCheck[] } | undefined,
): readonly PermitCheck[] {
  return boe?.permits ?? (declaration.kind === "sample" ? permits : []);
}
