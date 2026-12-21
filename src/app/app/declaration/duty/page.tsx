import type { Metadata } from "next";
import { DutyStep } from "@/components/app/duty/DutyStep";
import { PageTransition } from "@/components/motion/PageTransition";

export const metadata: Metadata = { title: "Duty" };

export default function Page() {
  return <PageTransition><DutyStep /></PageTransition>;
}
