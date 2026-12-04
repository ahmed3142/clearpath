// The app's authored moment: when the last HS code is confirmed, Box 33's "Confirmed"
// mark presses onto the Bill of Entry draft in the rail.
//
// The rail (DeclarationRail + SadCell) is a shared component and its Stamp is static by
// design ("authored motion lives in the caller"), so the press is played from here with
// the Web Animations API on the rail's own DOM: only on the confirm action, never on load
// or reload. Box 33 sits low in the rail, so its scroll frame is first brought round to
// it; otherwise the press can play below the frame's visible edge. Below lg the rail is
// in a closed drawer, so the press plays on the page's own echo mark instead
// ([data-box33-echo], rendered by ClassifyStep). With prefers-reduced-motion the cell is
// still brought into view, instantly, and the stamp simply appears (the end state).

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
/** Space kept between the cell and the edge of its scroll frame after scrolling. */
const MARGIN = 16;

function isBox33(cell: HTMLElement): boolean {
  // SadCell header: <BoxTag> renders "Box 33" (sr-only "Box " + number) as its first span.
  // SadCell has no data-box hook yet (shared file), so this follows its markup.
  const tag = cell.querySelector<HTMLElement>(":scope > div:first-child > span:first-child");
  return tag?.textContent?.replace(/\s+/g, " ").trim() === "Box 33";
}

/** Laid out and not inside a display:none ancestor (the closed drawer, the hidden aside). */
function isRendered(el: HTMLElement): boolean {
  return el.getClientRects().length > 0;
}

/** The nearest ancestor that scrolls vertically, short of the page itself. */
function scrollFrame(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
    const { overflowY } = getComputedStyle(p);
    if ((overflowY === "auto" || overflowY === "scroll") && p.scrollHeight > p.clientHeight) return p;
  }
  return null;
}

/**
 * Scrolls the cell's frame so the whole cell is in view (or its header, if the cell is
 * taller than the frame). Resolves once it is there. The page itself is not scrolled.
 */
function bringIntoView(cell: HTMLElement, reduced: boolean): Promise<void> {
  const frame = scrollFrame(cell);
  if (!frame) return Promise.resolve();
  const f = frame.getBoundingClientRect();
  const c = cell.getBoundingClientRect();
  // The frame can run past the viewport bottom when the page is scrolled to the top.
  const top = Math.max(f.top, 0) + MARGIN;
  const bottom = Math.min(f.bottom, window.innerHeight) - MARGIN;
  let delta = 0;
  if (c.top < top) delta = c.top - top;
  else if (c.bottom > bottom) delta = Math.min(c.bottom - bottom, c.top - top);
  const target = Math.max(0, Math.min(frame.scrollTop + delta, frame.scrollHeight - frame.clientHeight));
  if (Math.abs(target - frame.scrollTop) < 1) return Promise.resolve();

  if (reduced || !("onscrollend" in window)) {
    frame.scrollTop = target;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const done = () => {
      window.clearTimeout(timer);
      frame.removeEventListener("scrollend", done);
      resolve();
    };
    const timer = window.setTimeout(done, 600);
    frame.addEventListener("scrollend", done);
    frame.scrollTo({ top: target, behavior: "smooth" });
  });
}

function formColor(fallback: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue("--color-form").trim() || fallback;
}

function press(mark: HTMLElement, delay: number) {
  if (typeof mark.animate !== "function") return;
  // `scale` composes with the Stamp's own `rotate: -3deg`, so the tilt is kept.
  mark.animate(
    [
      { opacity: 0, scale: "1.7" },
      { opacity: 1, scale: "0.94", offset: 0.65 },
      { opacity: 1, scale: "1" },
    ],
    { duration: 300, delay, easing: EASE, fill: "backwards" },
  );
}

export function pressBox33Stamp(): void {
  if (typeof window === "undefined") return;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // The rail: whichever copy is on screen (the aside from lg; the drawer only when open).
  document.querySelectorAll<HTMLElement>('[data-state="stamped"]').forEach((cell) => {
    if (!isBox33(cell) || !isRendered(cell)) return;
    void bringIntoView(cell, reduced).then(() => {
      if (reduced) return;
      // The Stamp mark is the last element of the cell header row.
      const mark = cell.querySelector<HTMLElement>(":scope > div:first-child > :last-child");
      if (mark) press(mark, 140);
      if (typeof cell.animate === "function") {
        // The cell takes the impression: a form-green rule inside its edge, settling back.
        // (The rail's cells draw no border of their own; the hairlines are the grid gap.)
        const form = formColor("#0e6b4f");
        cell.animate([{ boxShadow: `inset 0 0 0 1px ${form}` }, { boxShadow: "inset 0 0 0 1px transparent" }], {
          duration: 520,
          delay: 300,
          easing: EASE,
          fill: "backwards",
        });
      }
    });
  });

  // Below lg: the page's own echo of the stamp, next to "Estimate duty".
  if (reduced) return;
  document.querySelectorAll<HTMLElement>("[data-box33-echo]").forEach((echo) => {
    const mark = echo.firstElementChild;
    if (mark instanceof HTMLElement && isRendered(mark)) press(mark, 140);
  });
}
