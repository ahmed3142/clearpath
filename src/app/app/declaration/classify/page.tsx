import type { Metadata } from "next";
import { StepPlaceholder } from "@/components/app/StepPlaceholder";

export const metadata: Metadata = { title: "Classify" };

// Placeholder: replaced by the real step screen in a later task.
export default function Page() {
  return <StepPlaceholder slug="classify" summary="Top three HS codes per line with confidence and a reason. You confirm each code." />;
}
