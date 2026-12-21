import { ViewTransition, type ReactNode } from "react";

/** Tags for navigations that move along the declaration: next step slides in from the right,
 *  an earlier step from the left. Untagged navigations fade. */
export const FORWARD = ["nav-forward"];
export const BACK = ["nav-back"];

const ENTER = { "nav-forward": "nav-forward", "nav-back": "nav-back", default: "page-in" };
const EXIT = { "nav-forward": "nav-forward", "nav-back": "nav-back", default: "page-out" };

/** Wraps a page's content so it animates when the route changes. Goes in page.tsx: layouts
 *  persist across navigations, so enter and exit never fire there. */
export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter={ENTER} exit={EXIT} default="none">
      {children}
    </ViewTransition>
  );
}
