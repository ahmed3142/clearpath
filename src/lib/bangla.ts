"use client";

import { useSyncExternalStore } from "react";
import { BANGLA_KEY } from "./bangla-boot";

const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function read(): boolean {
  return document.documentElement.dataset.bangla === "on";
}

/** Show or hide every Bangla second label, and remember the choice on this device. */
export function setBangla(on: boolean) {
  const root = document.documentElement;
  if (on) root.dataset.bangla = "on";
  else delete root.dataset.bangla;
  try {
    localStorage.setItem(BANGLA_KEY, on ? "on" : "off");
  } catch {
    // Private mode or storage off: the switch still works for this page view.
  }
  listeners.forEach((l) => l());
}

/** Whether Bangla second labels are showing. Off on the server; the boot script sets the truth. */
export function useBangla(): boolean {
  return useSyncExternalStore(subscribe, read, () => false);
}
