import { ApiError } from "./api/client";

/**
 * Where a screen's results come from: no API configured, waiting for it, its answer, or a
 * failure. incomplete: an uploaded invoice still lacks something the API needs.
 */
export type LiveStatus = "sample" | "loading" | "live" | "error" | "incomplete";

/** An uploaded invoice has no sample results to fall back on. */
export const NO_API = "This site is not connected to the ClearPath API, so nothing can be worked out.";

/** How long the agent's typing must rest before the API is asked again, in ms. */
export const REST_MS = 500;

/** A failure as a sentence for the screen. */
export function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : "Something went wrong while asking the ClearPath API.";
}
