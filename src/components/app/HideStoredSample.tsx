"use client";

import { useEffect } from "react";
import { DEMO_STORAGE_KEY } from "@/lib/demo-store";

const STYLE_ID = "own-invoice-loading";

// The pages are built with the sample in them. When this tab holds an uploaded invoice, keep
// the page blank until React has put the invoice in, so the sample never shows as if it were
// the agent's own. "upload":{ is how the store writes one.
const HIDE = `try{if((sessionStorage.getItem(${JSON.stringify(DEMO_STORAGE_KEY)})||"").includes('"upload":{')){var s=document.createElement("style");s.id="${STYLE_ID}";s.textContent="body{visibility:hidden}";document.head.appendChild(s)}}catch(e){}`;

export function HideStoredSample() {
  useEffect(() => document.getElementById(STYLE_ID)?.remove(), []);
  return (
    <script
      // Runs from the page's HTML, before the first paint. React does not run it in the browser.
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: HIDE }}
    />
  );
}
