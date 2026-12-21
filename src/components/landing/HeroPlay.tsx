"use client";

import { RotateCcw } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

/** Last step of the fill (the stamp) lands at about 3.9 s; Play again appears after that. */
const SEQUENCE_MS = 4000;

/**
 * Drives the hero fill on #hero-form with one attribute; the timing lives in CSS classes
 * in HeroForm. data-run="idle" hides the values, data-run="play" runs the sequence. Without
 * JavaScript or with reduced motion the attribute is never set and the final state shows.
 */
export function HeroPlay() {
  const ref = useRef<HTMLSpanElement>(null);
  const [motionOk, setMotionOk] = useState(false);
  const [canReplay, setCanReplay] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  // Take over from the pre-paint script before the browser paints a hydrated frame.
  useLayoutEffect(() => {
    const el = ref.current?.closest<HTMLElement>("#hero-form");
    if (!el) return;
    el.setAttribute("data-live", "");
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.removeAttribute("data-armed");
      return;
    }
    el.dataset.run = "idle";
    el.removeAttribute("data-armed");
    // An external system (the media query) decides whether the sequence may play.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMotionOk(true);
  }, []);

  const play = useCallback(() => {
    const el = ref.current?.closest<HTMLElement>("#hero-form");
    if (!el) return;
    window.clearTimeout(timer.current);
    setCanReplay(false);
    // Back to the hidden state, flush styles, then run: restarts every animation and transition.
    el.dataset.run = "idle";
    void el.offsetWidth;
    el.dataset.run = "play";
    timer.current = window.setTimeout(() => setCanReplay(true), SEQUENCE_MS);
  }, []);

  // Play once, when a third of the form is in view.
  useEffect(() => {
    const el = ref.current?.closest<HTMLElement>("#hero-form");
    if (!motionOk || !el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          play();
        }
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [motionOk, play]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <span ref={ref} className="contents">
      {motionOk ? (
        <button
          type="button"
          onClick={play}
          disabled={!canReplay}
          className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-control px-2.5 text-sm font-medium text-ink-2 transition-[background-color,color,opacity] duration-150 ease-form hover:bg-raised hover:text-ink disabled:opacity-0 sm:h-9"
        >
          <RotateCcw className="size-4" strokeWidth={1.5} aria-hidden="true" />
          Play again
        </button>
      ) : null}
    </span>
  );
}
