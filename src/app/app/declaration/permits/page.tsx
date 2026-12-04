import type { Metadata } from "next";
import { PermitsStep } from "@/components/app/permits/PermitsStep";

export const metadata: Metadata = { title: "BSW permits" };

export default function Page() {
  return <PermitsStep />;
}
