import type { Metadata } from "next";
import { DutyStep } from "@/components/app/duty/DutyStep";

export const metadata: Metadata = { title: "Duty" };

export default function Page() {
  return <DutyStep />;
}
