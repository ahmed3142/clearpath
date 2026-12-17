"use client";

// The declaration as the ClearPath API works it out: the Bill of Entry, its checks and the
// permits, for the codes and permit actions in the demo store. One request serves every
// screen; it is sent again whenever a pick or a permit action changes.
//
// Without NEXT_PUBLIC_API_URL, or when the API cannot be reached, screens show the sample
// results instead and say so.

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { boeRequest, fetchBoe, type LiveBoe } from "./api/boe";
import { ApiError, apiBase } from "./api/client";
import { useDemo } from "./demo-store";

export type LiveStatus = "sample" | "loading" | "live" | "error";

export type LiveDeclaration = {
  /**
   * sample: no API configured. loading: waiting for an answer; boe may hold the previous one.
   * live: boe answers the current request. error: the last request failed; screens fall back
   * to the sample results.
   */
  status: LiveStatus;
  boe?: LiveBoe;
  error?: string;
  retry(): void;
};

type Answer = { body: string; boe: LiveBoe } | { body: string; error: string };

const SAMPLE: LiveDeclaration = { status: "sample", retry: () => {} };

const LiveContext = createContext<LiveDeclaration>(SAMPLE);

function message(error: unknown): string {
  return error instanceof ApiError ? error.message : "Something went wrong while asking the ClearPath API.";
}

/** Permit ids the API can take back as "on file": every rule it reported, not the "none found" notes. */
function ruleIds(boe: LiveBoe): string[] {
  return boe.permits.filter((p) => p.status !== "not required").map((p) => p.id);
}

export function LiveDeclarationProvider({ children }: { children: ReactNode }) {
  const { hsPick, permitAction } = useDemo();
  const base = apiBase();
  const [knownIds, setKnownIds] = useState<ReadonlySet<string>>(() => new Set());
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [lastBoe, setLastBoe] = useState<LiveBoe | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);

  const body = useMemo(
    () => JSON.stringify(boeRequest(hsPick, permitAction, knownIds)),
    [hsPick, permitAction, knownIds],
  );

  useEffect(() => {
    if (!base) return;
    const controller = new AbortController();
    fetchBoe(base, JSON.parse(body), controller.signal)
      .then((boe) => {
        if (controller.signal.aborted) return;
        setAnswer({ body, boe });
        setLastBoe(boe);
        // Ids only ever join the set, so a new answer cannot send the requests round in a loop.
        setKnownIds((known) => {
          const fresh = ruleIds(boe).filter((id) => !known.has(id));
          return fresh.length === 0 ? known : new Set([...known, ...fresh]);
        });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setAnswer({ body, error: message(error) });
        // After a failure the screens show the sample, so the next wait shows it too.
        setLastBoe(undefined);
      });
    return () => controller.abort();
  }, [base, body, attempt]);

  // Forget the failed answer so the screens say they are working it out again.
  const retry = useCallback(() => {
    setAnswer(null);
    setAttempt((n) => n + 1);
  }, []);

  const value = useMemo<LiveDeclaration>(() => {
    if (!base) return SAMPLE;
    if (answer === null || answer.body !== body) return { status: "loading", boe: lastBoe, retry };
    if ("error" in answer) return { status: "error", error: answer.error, retry };
    return { status: "live", boe: answer.boe, retry };
  }, [base, answer, body, lastBoe, retry]);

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
 * one on screen may be for earlier choices.
 */
export function useApiReadyToFile(): boolean | undefined {
  const live = useLiveDeclaration();
  if (live.status === "live") return live.boe?.readyToFile;
  return live.status === "loading" ? false : undefined;
}
