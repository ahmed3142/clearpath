"use client";

// The one declaration in this tab, the sample or an uploaded invoice, and how far it has come.
// Lives in sessionStorage so a reload mid-flow keeps the user's place; "Reset demo" or "Delete
// this declaration" clears it. The invoice's page pictures stay in memory only: they are too
// large for sessionStorage. No server, no network.

import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from "react";
import type { Extraction, HeaderField, LineField } from "./api/extract";
import { declarationOf, type CurrentDeclaration } from "./current-declaration";
import {
  DEFAULT_HS_PICK,
  isKnownPick,
  lineKey,
  staleMarks,
  toCodeInfo,
  type HsCodeInfo,
  type HsInfo,
  type PermitGoods,
} from "./declaration";
import type { PermitCheck } from "./sample-data";
import type { DetailKey } from "./shipment-details";
import { STEP_SLUGS, type StepSlug } from "./steps";
import {
  fromExtraction,
  parseUploaded,
  withDetail,
  withHeader,
  withLine,
  withNewLine,
  withoutLine,
  type Uploaded,
  type Value,
} from "./uploaded";

export const DEMO_STORAGE_KEY = "clearpath-demo-v2";

export type PermitAction = "applied" | undefined;

export type DemoState = {
  done: Record<StepSlug, boolean>;
  /**
   * lineId → confirmed HS code (dotted, e.g. "8517.62.30"). lineId is lineKey(lineNo),
   * i.e. "1"–"6". Starts as DEFAULT_HS_PICK: the agent-confirmed pick from the sample data
   * for every line except the LED line ("3"), which starts unconfirmed. With the API, every
   * line starts unconfirmed.
   */
  hsPick: Record<string, string>;
  /** lineId → the wording and rates of the code the agent picked, which the sample may not have. */
  hsInfo: HsInfo;
  /** permitId → action the user took in this demo */
  permitAction: Record<string, PermitAction>;
  /** permitId → the goods it was marked for, so that a mark does not pass to other goods */
  permitGoods: PermitGoods;
  /** plain-language notes for importers */
  explain: boolean;
  /** The invoice the agent uploaded, with their corrections. null: the sample consignment. */
  upload: Uploaded | null;
};

export type DemoApi = DemoState & {
  /** What every screen reads its lines and names from. */
  declaration: CurrentDeclaration;
  markDone(s: StepSlug): void;
  confirmHs(lineId: string, code: HsCodeInfo): void;
  /** lines: those the document covers, see linesOfDocument(). */
  markApplied(id: string, lines: readonly number[]): void;
  /** Take back "received", on an uploaded declaration. */
  unmarkApplied(id: string): void;
  /** Drop the marks that do not cover the goods in the API's latest permit checks. */
  recheckMarks(permits: readonly PermitCheck[]): void;
  setExplain(v: boolean): void;
  reset(): void;
  /** Put back a state taken before "Reset demo" (the header's Undo). */
  restore(s: DemoState): void;
  /** Start a new declaration from an invoice the API read. Nothing of the last one is kept. */
  loadInvoice(x: Extraction, fileName: string): void;
  setHeader(field: HeaderField, value: Value): void;
  setLine(lineNo: number, field: LineField, value: Value): void;
  addLine(): void;
  removeLine(lineNo: number): void;
  setDetail(key: DetailKey, value: string): void;
};

function emptyDone(): Record<StepSlug, boolean> {
  return Object.fromEntries(STEP_SLUGS.map((s) => [s, false])) as Record<StepSlug, boolean>;
}

const INITIAL: DemoState = Object.freeze({
  done: emptyDone(),
  hsPick: { ...DEFAULT_HS_PICK },
  hsInfo: {},
  permitAction: {},
  permitGoods: {},
  explain: false,
  upload: null,
}) as DemoState;

// ---- external store (module scope, one per tab) ----

let state: DemoState = INITIAL;
let loaded = false;
/** What only lasts as long as the page: the invoice's pictures, and whether storage works. */
type Memory = { pageImages: Readonly<Record<number, string>>; saved: boolean };
const NO_MEMORY: Memory = Object.freeze({ pageImages: {}, saved: true });
let memory: Memory = NO_MEMORY;
const listeners = new Set<() => void>();

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** A stored state, with anything this version cannot show dropped. Exported for the tests. */
export function parse(raw: string | null): DemoState {
  if (!raw) return INITIAL;
  try {
    const data: unknown = JSON.parse(raw);
    if (!isRecord(data)) return INITIAL;
    const done = emptyDone();
    if (isRecord(data.done)) {
      for (const s of STEP_SLUGS) done[s] = data.done[s] === true;
    }
    const upload = data.upload ? parseUploaded(data.upload) : null;
    // An invoice that cannot be read back: start again, rather than show its codes on the sample.
    if (data.upload && !upload) return INITIAL;
    // Defaults first, then stored picks that name a line and either one of its candidates or
    // a code kept with its facts (drops stale keys such as the stub's "L3"). An uploaded
    // invoice has no defaults and no candidates.
    const hsPick: Record<string, string> = upload ? {} : { ...DEFAULT_HS_PICK };
    const hsInfo: Record<string, HsCodeInfo> = {};
    const kept = isRecord(data.hsInfo) ? data.hsInfo : {};
    if (isRecord(data.hsPick)) {
      for (const [k, v] of Object.entries(data.hsPick)) {
        const info = toCodeInfo(kept[k]);
        if (typeof v !== "string" || !isKnownPick(k, v, info)) continue;
        if (upload && !(info?.code === v && upload.lines.some((l) => lineKey(l.lineNo) === k))) continue;
        hsPick[k] = v;
        if (info?.code === v) hsInfo[k] = info;
      }
    }
    const permitAction: Record<string, PermitAction> = {};
    if (isRecord(data.permitAction)) {
      for (const [k, v] of Object.entries(data.permitAction)) if (v === "applied") permitAction[k] = v;
    }
    const permitGoods: Record<string, Record<string, string>> = {};
    if (isRecord(data.permitGoods)) {
      for (const [id, goods] of Object.entries(data.permitGoods)) {
        if (!permitAction[id] || !isRecord(goods)) continue;
        permitGoods[id] = Object.fromEntries(
          Object.entries(goods).filter((g): g is [string, string] => typeof g[1] === "string"),
        );
      }
    }
    return { done, hsPick, hsInfo, permitAction, permitGoods, explain: data.explain === true, upload };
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

function write(next: DemoState, pageImages = memory.pageImages) {
  state = next;
  let saved = true;
  try {
    if (next === INITIAL) window.sessionStorage.removeItem(DEMO_STORAGE_KEY);
    else window.sessionStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Keep the in-memory state, and say so: a reload would bring back something older.
    saved = false;
    try {
      window.sessionStorage.removeItem(DEMO_STORAGE_KEY);
    } catch {
      // storage is blocked altogether
    }
  }
  if (saved !== memory.saved || pageImages !== memory.pageImages) memory = { pageImages, saved };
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

/** Exported for the tests. */
export function getSnapshot() {
  load();
  return state;
}

function getServerSnapshot() {
  return INITIAL;
}

/**
 * Change the uploaded declaration. What later steps worked out no longer stands, so they count
 * as walked again only once the agent has been back through them.
 */
function edit(fn: (u: Uploaded) => Uploaded, forget?: number) {
  update((st) => {
    if (!st.upload) return st;
    const { hsPick, hsInfo } = st;
    const key = forget === undefined ? undefined : lineKey(forget);
    const without = <T,>(all: Readonly<Record<string, T>>) =>
      Object.fromEntries(Object.entries(all).filter(([k]) => k !== key));
    return {
      ...st,
      upload: fn(st.upload),
      // A code was confirmed for the goods as they were described.
      ...(key === undefined ? {} : { hsPick: without(hsPick), hsInfo: without(hsInfo) }),
      done: {
        ...st.done,
        ...(key === undefined ? {} : { classify: false }),
        duty: false,
        permits: false,
        "bill-of-entry": false,
      },
    };
  });
}

/** Without these marks, and with the steps that relied on them to be walked again. */
function withoutMarks(st: DemoState, ids: readonly string[]): DemoState {
  const keep = <T,>(all: Readonly<Record<string, T>>) =>
    Object.fromEntries(Object.entries(all).filter(([id]) => !ids.includes(id)));
  return {
    ...st,
    permitAction: keep(st.permitAction),
    permitGoods: keep(st.permitGoods),
    done: { ...st.done, permits: false, "bill-of-entry": false },
  };
}

/** Exported for the tests; screens use useDemo(). */
export const actions = {
  markDone(s: StepSlug) {
    update((st) => (st.done[s] ? st : { ...st, done: { ...st.done, [s]: true } }));
  },
  confirmHs(lineId: string, picked: HsCodeInfo) {
    const info = toCodeInfo(picked);
    if (!info) return;
    update((st) => ({
      ...st,
      hsPick: { ...st.hsPick, [lineId]: info.code },
      hsInfo: { ...st.hsInfo, [lineId]: info },
    }));
  },
  markApplied(id: string, lines: readonly number[]) {
    update((st) => {
      const goods = declarationOf(st.upload).lines.filter((l) => lines.includes(l.lineNo));
      return {
        ...st,
        permitAction: { ...st.permitAction, [id]: "applied" },
        permitGoods: {
          ...st.permitGoods,
          [id]: Object.fromEntries(goods.map((l) => [lineKey(l.lineNo), l.rawText])),
        },
      };
    });
  },
  unmarkApplied(id: string) {
    update((st) => withoutMarks(st, [id]));
  },
  recheckMarks(permits: readonly PermitCheck[]) {
    load();
    const stale = staleMarks(state.permitAction, state.permitGoods, permits, declarationOf(state.upload).lines);
    if (stale.length > 0) update((st) => withoutMarks(st, stale));
  },
  setExplain(v: boolean) {
    update((st) => ({ ...st, explain: v }));
  },
  reset() {
    load();
    write(INITIAL, NO_MEMORY.pageImages);
  },
  restore(s: DemoState) {
    load();
    write(parse(JSON.stringify(s)));
  },
  loadInvoice(x: Extraction, fileName: string) {
    load();
    write(
      {
        done: { ...emptyDone(), upload: true },
        hsPick: {},
        hsInfo: {},
        permitAction: {},
        permitGoods: {},
        explain: state.explain,
        upload: fromExtraction(x, fileName, newKey()),
      },
      Object.fromEntries(x.pages.map((p) => [p.page, p.image])),
    );
  },
  setHeader(field: HeaderField, value: Value) {
    edit((u) => withHeader(u, field, value));
  },
  setLine(lineNo: number, field: LineField, value: Value) {
    edit((u) => withLine(u, lineNo, field, value), field === "rawText" ? lineNo : undefined);
  },
  addLine() {
    edit(withNewLine);
  },
  removeLine(lineNo: number) {
    edit((u) => withoutLine(u, lineNo), lineNo);
  },
  setDetail(key: DetailKey, value: string) {
    edit((u) => withDetail(u, key, value));
  },
};

let loads = 0;
/** A name for this load of an invoice. Only has to differ from the one before it. */
const newKey = () => `invoice-${Date.now().toString(36)}-${++loads}`;

// ---- React bindings ----

const DemoContext = createContext<DemoApi | null>(null);

export function DemoProvider({ children }: { children: ReactNode }) {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const declaration = useMemo(() => declarationOf(snapshot.upload), [snapshot.upload]);
  const value = useMemo<DemoApi>(() => ({ ...snapshot, declaration, ...actions }), [snapshot, declaration]);
  return <DemoContext.Provider value={value}>{children}</DemoContext.Provider>;
}

export function useDemo(): DemoApi {
  const ctx = useContext(DemoContext);
  if (!ctx) throw new Error("useDemo() must be used inside <DemoProvider>");
  return ctx;
}

/** The uploaded invoice's page pictures by page number, and whether a reload would keep the rest. */
export function usePageMemory(): Memory {
  return useSyncExternalStore(
    subscribe,
    () => memory,
    () => NO_MEMORY,
  );
}
