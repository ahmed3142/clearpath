import type { Metadata } from "next";
import { PermitsStep } from "@/components/app/permits/PermitsStep";
import { PageTransition } from "@/components/motion/PageTransition";

export const metadata: Metadata = { title: "BSW permits" };

export default function Page() {
  return <PageTransition><PermitsStep /></PageTransition>;
}
