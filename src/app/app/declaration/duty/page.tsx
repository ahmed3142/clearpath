import type { Metadata } from "next";
import { StepPlaceholder } from "@/components/app/StepPlaceholder";

export const metadata: Metadata = { title: "Duty" };

// Placeholder: replaced by the real step screen in a later task.
export default function Page() {
  return <StepPlaceholder slug="duty" summary="CD, RD, SD, VAT, AIT and AT per line from the FY2026-27 operative tariff." />;
}
