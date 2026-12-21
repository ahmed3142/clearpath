import type { Metadata } from "next";
import { DeclarationsQueue } from "@/components/app/queue/DeclarationsQueue";
import { PageTransition } from "@/components/motion/PageTransition";

export const metadata: Metadata = { title: "Declarations" };

export default function DeclarationsPage() {
  return (
    <PageTransition>
      <main id="main" className="mx-auto w-full max-w-[1600px] px-4 py-8 sm:px-6">
        <DeclarationsQueue />
      </main>
    </PageTransition>
  );
}
