"use client";

// The HS codes the ClearPath API suggests for each invoice line. One request serves the
// Classify step and the Bill of Entry request, which uses the first code of a line the agent
// has not confirmed yet. Without NEXT_PUBLIC_API_URL, or when the API cannot be reached, the
// Classify step shows the sample's codes for the sample, and none for an uploaded invoice.

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { apiBase } from "./api/client";
import { appMode } from "./app-mode";
import { fetchSuggestions, hsConsignment, type HsConsignment, type Suggestions } from "./api/hs";
import { SAMPLE_DECLARATION, type DeclarationLine } from "./current-declaration";
import { useDemo } from "./demo-store";
import { errorMessage, NO_API, REST_MS, type LiveStatus } from "./live-status";

export type LiveSuggestions = {
  /** As in LiveDeclaration, but a wait never shows an earlier answer: it would be for other lines. */
  status: LiveStatus;
  /** The invoice lines to classify. */
  lines: readonly DeclarationLine[];
  /** What the codes are priced against. */
  invoice: HsConsignment;
  /** Set when status is "live". */
  suggestions?: Suggestions;
  error?: string;
  retry(): void;
};

type Answer = { body: string; suggestions: Suggestions } | { body: string; error: string };

const SuggestionsContext = createContext<LiveSuggestions>({
  status: "sample",
  lines: SAMPLE_DECLARATION.lines,
  invoice: hsConsignment(SAMPLE_DECLARATION),
  retry: () => {},
});

export function LiveSuggestionsProvider({ children }: { children: ReactNode }) {
  const { declaration, done } = useDemo();
  const uploaded = declaration.kind === "upload";
  // Nothing started yet: the sample is not on screen, so do not ask the API about it.
  const base = appMode(declaration, done) === "empty" ? undefined : apiBase();
  const invoice = useMemo(() => hsConsignment(declaration), [declaration]);
  const body = useMemo(() => JSON.stringify(invoice), [invoice]);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!base) return;
    const controller = new AbortController();
    const ask = () =>
      fetchSuggestions(base, JSON.parse(body), controller.signal)
        .then((suggestions) => {
          if (!controller.signal.aborted) setAnswer({ body, suggestions });
        })
        .catch((error: unknown) => {
          if (!controller.signal.aborted) setAnswer({ body, error: errorMessage(error) });
        });
    // The sample never changes; an uploaded invoice does with every correction.
    const timer = window.setTimeout(ask, uploaded ? REST_MS : 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [base, body, attempt, uploaded]);

  const retry = useCallback(() => {
    setAnswer(null);
    setAttempt((n) => n + 1);
  }, []);

  const value = useMemo<LiveSuggestions>(() => {
    const common = { lines: declaration.lines, invoice, retry };
    if (!base) return uploaded ? { ...common, status: "error", error: NO_API } : { ...common, status: "sample" };
    // An answer for other lines is stale: never show its codes against these ones.
    if (answer === null || answer.body !== body) return { ...common, status: "loading" };
    if ("error" in answer) return { ...common, status: "error", error: answer.error };
    return { ...common, status: "live", suggestions: answer.suggestions };
  }, [base, answer, body, declaration, uploaded, invoice, retry]);

  return <SuggestionsContext.Provider value={value}>{children}</SuggestionsContext.Provider>;
}

export function useLiveSuggestions(): LiveSuggestions {
  return useContext(SuggestionsContext);
}
