import type { Metadata } from "next";
import { ClassifyStep } from "@/components/app/classify/ClassifyStep";

export const metadata: Metadata = { title: "Classify" };

export default function Page() {
  return <ClassifyStep />;
}
