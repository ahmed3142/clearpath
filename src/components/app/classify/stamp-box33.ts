// The app's authored moment: when the last HS code is confirmed, Box 33's "Confirmed"
// mark presses onto the Bill of Entry draft in the rail.
//
// The rail (DeclarationRail + SadCell) is a shared component and its Stamp is static by
// design ("authored motion lives in the caller"), so the press is played from here with
// the Web Animations API on the rail's own DOM: only on the confirm action, never on load
// or reload. With prefers-reduced-motion the stamp simply appears (the end state).

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

function isBox33(cell: HTMLElement): boolean {
  // SadCell header: <BoxTag> renders "Box 33" (sr-only "Box " + number) as its first span.
  const tag = cell.querySelector<HTMLElement>(":scope > div:first-child > span:first-child");
  return tag?.textContent?.replace(/\s+/g, " ").trim() === "Box 33";
}

export function pressBox33Stamp(): void {
  if (typeof window === "undefined") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const cells = document.querySelectorAll<HTMLElement>('[data-state="stamped"]');
  cells.forEach((cell) => {
    if (!isBox33(cell)) return;
    // The Stamp mark is the last element of the cell header row.
    const mark = cell.querySelector<HTMLElement>(":scope > div:first-child > :last-child");
    if (mark && typeof mark.animate === "function") {
      // `scale` composes with the Stamp's own `rotate: -3deg`, so the tilt is kept.
      mark.animate(
        [
          { opacity: 0, scale: "1.7" },
          { opacity: 1, scale: "0.94", offset: 0.65 },
          { opacity: 1, scale: "1" },
        ],
        { duration: 300, delay: 140, easing: EASE, fill: "backwards" },
      );
    }
    if (typeof cell.animate === "function") {
      // The cell takes the impression: its rule darkens to form green and settles back.
      cell.animate([{ borderColor: "#0e6b4f" }, { borderColor: getComputedStyle(cell).borderColor }], {
        duration: 520,
        delay: 300,
        easing: EASE,
        fill: "backwards",
      });
    }
  });
}
