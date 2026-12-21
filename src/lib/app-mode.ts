import type { CurrentDeclaration } from "./current-declaration";
import type { StepSlug } from "./steps";

/**
 * empty: nothing started, the product's first screens. own: the agent's uploaded invoice.
 * demo: the sample consignment, entered only from the homepage's "Try the demo" (/demo/).
 */
export type AppMode = "empty" | "demo" | "own";

export function appMode(declaration: CurrentDeclaration, done: Readonly<Record<StepSlug, boolean>>): AppMode {
  if (declaration.kind === "upload") return "own";
  return done.upload ? "demo" : "empty";
}
