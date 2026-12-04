import type { Metadata } from "next";
import { BillOfEntryStep } from "@/components/app/boe/BillOfEntryStep";

export const metadata: Metadata = { title: "Bill of Entry" };

export default function Page() {
  return <BillOfEntryStep />;
}
