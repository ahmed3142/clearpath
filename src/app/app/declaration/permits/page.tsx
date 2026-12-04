import type { Metadata } from "next";
import { StepPlaceholder } from "@/components/app/StepPlaceholder";

export const metadata: Metadata = { title: "BSW permits" };

// Placeholder: replaced by the real step screen in a later task.
export default function Page() {
  return <StepPlaceholder slug="permits" summary="Bangladesh Single Window permits these goods need, and which are missing." />;
}
