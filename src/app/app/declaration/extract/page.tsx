import type { Metadata } from "next";
import { ExtractStep } from "@/components/app/extract/ExtractStep";
import { PageTransition } from "@/components/motion/PageTransition";

export const metadata: Metadata = { title: "Extract" };

export default function Page() {
  return <PageTransition><ExtractStep /></PageTransition>;
}
