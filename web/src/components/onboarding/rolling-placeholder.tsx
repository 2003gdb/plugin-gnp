'use client';

import { useEffect, useState } from 'react';
import type { JSX } from 'react';

const INTERVAL_MS = 4500;
const LAYER = 'absolute inset-x-0 top-0';

/** Counts up every 4.5 seconds; stands still while `paused`. */
export function useTick(paused: boolean): number {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => {
      setTick((value) => value + 1);
    }, INTERVAL_MS);
    return () => {
      clearInterval(id);
    };
  }, [paused]);

  return tick;
}

/**
 * Placeholder that rolls: the old text is pushed up and out, the new one comes in from below.
 * Sits over a field (which must be `relative`) and ignores pointer events. `tick` picks the text.
 */
export function RollingPlaceholder({
  texts,
  tick,
}: {
  texts: readonly string[];
  tick: number;
}): JSX.Element {
  const count = texts.length;
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-4 top-3 bottom-3 overflow-hidden text-base text-neutral-400"
    >
      {tick > 0 ? (
        <p key={`out-${String(tick)}`} className={`${LAYER} roll-out`}>
          {texts[(tick - 1) % count]}
        </p>
      ) : null}
      <p key={`in-${String(tick)}`} className={`${LAYER} ${tick > 0 ? 'roll-in' : ''}`}>
        {texts[tick % count]}
      </p>
    </div>
  );
}
