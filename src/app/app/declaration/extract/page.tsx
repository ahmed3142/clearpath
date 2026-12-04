import type { Metadata } from "next";
import { ExtractStep } from "@/components/app/extract/ExtractStep";

export const metadata: Metadata = { title: "Extract" };

export default function Page() {
  return <ExtractStep />;
}
