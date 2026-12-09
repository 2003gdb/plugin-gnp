'use client';

// Overlay canvas that fires the brand-palette confetti burst whenever `burstId` increments (> 0).
import { useEffect, useRef, type JSX } from 'react';
import { runBrandConfetti } from './confetti';

export function ConfettiCanvas({ burstId }: { readonly burstId: number }): JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (burstId <= 0) return;
    const canvas = ref.current;
    if (canvas === null) return;
    return runBrandConfetti(canvas);
  }, [burstId]);

  return (
    <canvas
      ref={ref}
      aria-hidden
      className="pointer-events-none absolute inset-0 z-30 h-full w-full"
    />
  );
}
