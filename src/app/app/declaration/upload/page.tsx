import type { Metadata } from "next";
import { StepPlaceholder } from "@/components/app/StepPlaceholder";

export const metadata: Metadata = { title: "Upload" };

// Placeholder: replaced by the real step screen in a later task.
export default function Page() {
  return <StepPlaceholder slug="upload" summary="Commercial invoice, packing list, bill of lading and LC copy for this consignment." />;
}
