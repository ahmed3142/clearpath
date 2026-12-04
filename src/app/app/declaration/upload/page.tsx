import type { Metadata } from "next";
import { DocumentUpload } from "@/components/app/upload/DocumentUpload";

export const metadata: Metadata = { title: "Upload" };

export default function Page() {
  return <DocumentUpload />;
}
