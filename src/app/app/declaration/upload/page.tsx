import type { Metadata } from "next";
import { DocumentUpload } from "@/components/app/upload/DocumentUpload";
import { PageTransition } from "@/components/motion/PageTransition";

export const metadata: Metadata = { title: "Upload" };

export default function Page() {
  return <PageTransition><DocumentUpload /></PageTransition>;
}
