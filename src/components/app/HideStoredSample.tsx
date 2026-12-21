"use client";

import { useEffect } from "react";
import { DEMO_STORAGE_KEY } from "@/lib/demo-store";

const STYLE_ID = "own-invoice-loading";

// The pages are built with nothing started. When this tab holds an uploaded invoice or the demo,
// keep the page blank until React has put it in, so the empty screens never flash first.
// "upload":{ is how the store writes an invoice, "upload":true the demo's chosen documents.
const HIDE = `try{var v=sessionStorage.getItem(${JSON.stringify(DEMO_STORAGE_KEY)})||"";if(v.includes('"upload":{')||v.includes('"upload":true')){var s=document.createElement("style");s.id="${STYLE_ID}";s.textContent="body{visibility:hidden}";document.head.appendChild(s)}}catch(e){}`;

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
