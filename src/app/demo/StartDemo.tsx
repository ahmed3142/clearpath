"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { actions } from "@/lib/demo-store";

/** "Try the demo": a fresh walk through the sample consignment, starting at the declarations list. */
export function StartDemo() {
  const router = useRouter();
  useEffect(() => {
    actions.reset();
    actions.markDone("upload");
    router.replace("/app/");
  }, [router]);
  return (
    <main id="main" className="grid min-h-dvh place-items-center text-ink-2">
      Opening the demo…
    </main>
  );
}
