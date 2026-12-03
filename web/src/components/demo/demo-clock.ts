'use client';

// The clock shared by the /demo animations. It starts when the animation comes into view; "skip"
// jumps to the end and "replay" starts over. With reduced motion it stays at the end.
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { RefObject } from 'react';

export const DEMO_TICK_MS = 50;
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

function subscribeReducedMotion(onChange: () => void): () => void {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener('change', onChange);
  return () => {
    query.removeEventListener('change', onChange);
  };
}
const prefersReducedMotion = (): boolean => window.matchMedia(REDUCED_MOTION).matches;
const serverReducedMotion = (): boolean => false;

/** True once the element has been on screen; it stays true. */
function useSeen(element: RefObject<HTMLElement | null>): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const node = element.current;
    if (node === null || seen) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setSeen(true);
      },
      { threshold: 0.35 },
    );
    observer.observe(node);
    return () => {
      observer.disconnect();
    };
  }, [element, seen]);
  return seen;
}

export interface DemoClock {
  readonly now: number;
  readonly done: boolean;
  readonly reducedMotion: boolean;
  /** Skip to the end while playing; start over once done. */
  readonly skipOrReplay: () => void;
}

export function useDemoClock(element: RefObject<HTMLElement | null>, end: number): DemoClock {
  const seen = useSeen(element);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    prefersReducedMotion,
    serverReducedMotion,
  );
  const [clock, setClock] = useState(0);
  const now = reducedMotion ? end : clock;
  const done = now >= end;

  useEffect(() => {
    if (!seen || done) return;
    const timer = window.setInterval(() => {
      setClock((current) => Math.min(current + DEMO_TICK_MS, end));
    }, DEMO_TICK_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, [seen, done, end]);

  const skipOrReplay = (): void => {
    setClock(done ? 0 : end);
  };
  return { now, done, reducedMotion, skipOrReplay };
}
