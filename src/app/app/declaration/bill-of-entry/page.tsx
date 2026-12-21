import type { Metadata } from "next";
import { BillOfEntryStep } from "@/components/app/boe/BillOfEntryStep";
import { PageTransition } from "@/components/motion/PageTransition";

export const metadata: Metadata = { title: "Bill of Entry" };

export default function Page() {
  return <PageTransition><BillOfEntryStep /></PageTransition>;
}
