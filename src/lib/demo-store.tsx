"use client";

// Demo progress for the one sample declaration. Lives in sessionStorage so a reload
// mid-flow keeps the user's place; "Reset demo" clears it. No server, no network.

import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { DEFAULT_HS_PICK, isKnownPick } from "./declaration";
import { STEP_SLUGS, type StepSlug } from "./steps";

export const DEMO_STORAGE_KEY = "clearpath-demo-v1";

export type PermitAction = "applied" | undefined;

export type DemoState = {
  done: Record<StepSlug, boolean>;
  /**
   * lineId → confirmed HS code (dotted, e.g. "8517.62.30"). lineId is lineKey(lineNo),
   * i.e. "1"–"6". Starts as DEFAULT_HS_PICK: the agent-confirmed pick from the sample data
   * for every line except the LED line ("3"), which starts unconfirmed.
   */
  hsPick: Record<string, string>;
  /** permitId → action the user took in this demo */
  permitAction: Record<string, PermitAction>;
  /** plain-language notes for importers */
  explain: boolean;
};

export type DemoApi = DemoState & {
  markDone(s: StepSlug): void;
  confirmHs(lineId: string, code: string): void;
  markApplied(id: string): void;
  setExplain(v: boolean): void;
  reset(): void;
  /** Put back a state taken before "Reset demo" (the header's Undo). */
  restore(s: DemoState): void;
};

function emptyDone(): Record<StepSlug, boolean> {
  return Object.fromEntries(STEP_SLUGS.map((s) => [s, false])) as Record<StepSlug, boolean>;
}

const INITIAL: DemoState = Object.freeze({
  done: emptyDone(),
  hsPick: { ...DEFAULT_HS_PICK },
  permitAction: {},
  explain: false,
}) as DemoState;

// ---- external store (module scope, one per tab) ----

let state: DemoState = INITIAL;
let loaded = false;
const listeners = new Set<() => void>();

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function parse(raw: string | null): DemoState {
  if (!raw) return INITIAL;
  try {
    const data: unknown = JSON.parse(raw);
    if (!isRecord(data)) return INITIAL;
    const done = emptyDone();
    if (isRecord(data.done)) {
      for (const s of STEP_SLUGS) done[s] = data.done[s] === true;
    }
    // Defaults first, then stored picks that name a real line and one of its candidates
    // (drops stale keys such as the stub's "L3").
    const hsPick: Record<string, string> = { ...DEFAULT_HS_PICK };
    if (isRecord(data.hsPick)) {
      for (const [k, v] of Object.entries(data.hsPick)) if (typeof v === "string" && isKnownPick(k, v)) hsPick[k] = v;
    }
    const permitAction: Record<string, PermitAction> = {};
    if (isRecord(data.permitAction)) {
      for (const [k, v] of Object.entries(data.permitAction)) if (v === "applied") permitAction[k] = v;
    }
    return { done, hsPick, permitAction, explain: data.explain === true };
  } catch {
    return INITIAL;
  }
}

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    state = parse(window.sessionStorage.getItem(DEMO_STORAGE_KEY));
  } catch {
    state = INITIAL; // storage blocked (private mode, sandboxed iframe): run in memory
  }
}

function write(next: DemoState) {
  state = next;
  try {
    if (next === INITIAL) window.sessionStorage.removeItem(DEMO_STORAGE_KEY);
    else window.sessionStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // keep the in-memory state
  }
  listeners.forEach((l) => l());
}

function update(fn: (s: DemoState) => DemoState) {
  load();
  write(fn(state));
}

function subscribe(listener: () => void) {
  load();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  load();
  return state;
}

function getServerSnapshot() {
  return INITIAL;
}

const actions = {
  markDone(s: StepSlug) {
    update((st) => (st.done[s] ? st : { ...st, done: { ...st.done, [s]: true } }));
  },
  confirmHs(lineId: string, code: string) {
    update((st) => ({ ...st, hsPick: { ...st.hsPick, [lineId]: code } }));
  },
  markApplied(id: string) {
    update((st) => ({ ...st, permitAction: { ...st.permitAction, [id]: "applied" } }));
  },
  setExplain(v: boolean) {
    update((st) => ({ ...st, explain: v }));
  },
  reset() {
    load();
    write(INITIAL);
  },
  restore(s: DemoState) {
    load();
    write(parse(JSON.stringify(s)));
  },
};

// ---- React bindings ----

const DemoContext = createContext<DemoApi | null>(null);

export function DemoProvider({ children }: { children: ReactNode }) {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const value = useMemo<DemoApi>(() => ({ ...snapshot, ...actions }), [snapshot]);
  return <DemoContext.Provider value={value}>{children}</DemoContext.Provider>;
}

export function useDemo(): DemoApi {
  const ctx = useContext(DemoContext);
  if (!ctx) throw new Error("useDemo() must be used inside <DemoProvider>");
  return ctx;
}
