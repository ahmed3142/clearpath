import type { Metadata } from "next";
import { StepPlaceholder } from "@/components/app/StepPlaceholder";

export const metadata: Metadata = { title: "Bill of Entry" };

// Placeholder: replaced by the real step screen in a later task.
export default function Page() {
  return <StepPlaceholder slug="bill-of-entry" summary="The SAD-format draft with a validation list, ready to key into ASYCUDA World." />;
}
