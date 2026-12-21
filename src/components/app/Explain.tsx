"use client";

import type { ReactNode } from "react";
import { useDemo } from "@/lib/demo-store";

/** Shown only while "Explain terms" is on: the place for any explanation longer than a line. */
export function Explain({ children }: { children: ReactNode }) {
  const { explain } = useDemo();
  return explain ? <>{children}</> : null;
}
