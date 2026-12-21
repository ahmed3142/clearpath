"use client";

// The declaration as the ClearPath API works it out: the Bill of Entry, its checks and the
// permits, for the codes and permit actions in the demo store. One request serves every
// screen; it is sent again whenever a pick or a permit action changes.
//
// Without NEXT_PUBLIC_API_URL, or when the API cannot be reached, screens show the sample
// results instead and say so. That holds for the sample consignment only: an uploaded invoice
// without an answer has no results at all, and the screens say what is missing.

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { boeRequest, fetchBoe, uploadedRequest, type LiveBoe } from "./api/boe";
import { appMode } from "./app-mode";
import { apiBase } from "./api/client";
import { allHsConfirmed, lineKey } from "./declaration";
import { useDemo } from "./demo-store";
import { errorMessage, NO_API, REST_MS, type LiveStatus } from "./live-status";
import { useLiveSuggestions } from "./live-suggestions";

export type { LiveStatus } from "./live-status";

export type LiveDeclaration = {
  /**
   * sample: no API configured. loading: waiting for an answer; boe may hold the previous one.
   * live: boe answers the current request. error: the last request failed; screens fall back
   * to the sample results, if the sample is on screen. incomplete: an uploaded invoice lacks
   * details the Bill of Entry needs, so nothing was asked.
   */
  status: LiveStatus;
  boe?: LiveBoe;
  error?: string;
  retry(): void;
};

type Answer = { body: string; boe: LiveBoe } | { body: string; error: string };

const SAMPLE: LiveDeclaration = { status: "sample", retry: () => {} };

const LiveContext = createContext<LiveDeclaration>(SAMPLE);

/** Permit ids the API can take back as "on file": every rule it reported, not the "none found" notes. */
function ruleIds(boe: LiveBoe): string[] {
  return boe.permits.filter((p) => p.status !== "not required").map((p) => p.id);
}

export function LiveDeclarationProvider({ children }: { children: ReactNode }) {
  const { hsPick, permitAction, declaration, recheckMarks, done } = useDemo();
  const uploaded = declaration.kind === "upload";
  // Nothing started yet: the sample is not on screen, so do not ask the API about it.
  const base = appMode(declaration, done) === "empty" ? undefined : apiBase();
  const { status: suggesting, suggestions } = useLiveSuggestions();
  // A line the agent has not confirmed goes at its top suggestion, so wait for those first.
  const waiting = suggesting === "loading" && !allHsConfirmed(hsPick, declaration.classifications);
  const suggested = useMemo(
    () =>
      suggestions &&
      Object.fromEntries(Object.entries(suggestions.byLine).map(([no, codes]) => [lineKey(Number(no)), codes[0]?.code])),
    [suggestions],
  );
  const [knownIds, setKnownIds] = useState<ReadonlySet<string>>(() => new Set());
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [last, setLast] = useState<{ key: string; boe: LiveBoe } | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);

  const { key } = declaration;

  /** undefined while an uploaded invoice lacks something the API needs. */
  const body = useMemo(() => {
    const request =
      declaration.kind === "upload"
        ? uploadedRequest(declaration.upload, hsPick, permitAction, knownIds, suggested)
        : boeRequest(hsPick, permitAction, knownIds, suggested);
    return request && JSON.stringify(request);
  }, [declaration, hsPick, permitAction, knownIds, suggested]);

  useEffect(() => {
    if (!base || waiting || body === undefined) return;
    const controller = new AbortController();
    const ask = () =>
      fetchBoe(base, JSON.parse(body), controller.signal)
        .then((boe) => {
          if (controller.signal.aborted) return;
          setAnswer({ body, boe });
          setLast({ key, boe });
          // Ids only ever join the set, so a new answer cannot send the requests round in a loop.
          setKnownIds((known) => {
            const fresh = ruleIds(boe).filter((id) => !known.has(id));
            return fresh.length === 0 ? known : new Set([...known, ...fresh]);
          });
          // A mark that falls here changes the request, so this answer never shows as the current one.
          recheckMarks(boe.permits);
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          setAnswer({ body, error: errorMessage(error) });
          // After a failure the screens show the sample, so the next wait shows it too.
          setLast(undefined);
        });
    const timer = window.setTimeout(ask, uploaded ? REST_MS : 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [base, body, attempt, waiting, uploaded, key, recheckMarks]);

  // Forget the failed answer so the screens say they are working it out again.
  const retry = useCallback(() => {
    setAnswer(null);
    setAttempt((n) => n + 1);
  }, []);

  const value = useMemo<LiveDeclaration>(() => {
    if (!base) return uploaded ? { status: "error", error: NO_API, retry } : SAMPLE;
    if (body === undefined) return { status: "incomplete", retry };
    if (answer === null || answer.body !== body) {
      // Never another declaration's answer, not even for a moment.
      return { status: "loading", boe: last?.key === key ? last.boe : undefined, retry };
    }
    if ("error" in answer) return { status: "error", error: answer.error, retry };
    return { status: "live", boe: answer.boe, retry };
  }, [base, answer, body, last, key, uploaded, retry]);

  return <LiveContext.Provider value={value}>{children}</LiveContext.Provider>;
}

export function useLiveDeclaration(): LiveDeclaration {
  return useContext(LiveContext);
}

/** The API's answer to show, if any: the current one, or the previous one while a new one loads. */
export function useLiveBoe(): LiveBoe | undefined {
  const live = useLiveDeclaration();
  return live.status === "live" || live.status === "loading" ? live.boe : undefined;
}

/**
 * The API's verdict on filing. undefined when the screens show the sample (no API, or it
 * failed), so the sample's own rules decide; false while an answer is on its way, since the
 * one on screen may be for earlier choices. An uploaded invoice is ready only if the API says so.
 */
export function useApiReadyToFile(): boolean | undefined {
  const live = useLiveDeclaration();
  const { declaration } = useDemo();
  if (live.status === "live") return live.boe?.readyToFile;
  if (declaration.kind === "upload") return false;
  return live.status === "loading" ? false : undefined;
}
