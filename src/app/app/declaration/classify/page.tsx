import type { Metadata } from "next";
import { ClassifyStep } from "@/components/app/classify/ClassifyStep";
import { PageTransition } from "@/components/motion/PageTransition";

export const metadata: Metadata = { title: "Classify" };

export default function Page() {
  return <PageTransition><ClassifyStep /></PageTransition>;
}
