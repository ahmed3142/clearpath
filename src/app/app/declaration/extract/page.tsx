import type { Metadata } from "next";
import { StepPlaceholder } from "@/components/app/StepPlaceholder";

export const metadata: Metadata = { title: "Extract" };

// Placeholder: replaced by the real step screen in a later task.
export default function Page() {
  return <StepPlaceholder slug="extract" summary="Line items read from the commercial invoice, each traced to its source line." />;
}
