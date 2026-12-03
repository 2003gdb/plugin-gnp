'use client';

// The /demo/crm page: the portal's CRM playing on its own, like a screen recording. Sofia arrives
// from WhatsApp, the agent finds her, reads what the assistant collected and the chat, marks her as
// quoted and writes a note, which saves by itself. The screen is drawn at a fixed size and scaled to
// fit, so the cursor lands on the same spot at any width.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { JSX, RefObject } from 'react';
import { DEMO_TICK_MS, useDemoClock } from './demo-clock';
import { ClientPanel } from './crm-demo-panel';
import { ClientsList, DemoSidebar } from './crm-demo-table';
import { CRM_TIMELINE, crmFrameAt } from './crm-demo-timeline';
import type { CrmFrame, CursorTarget } from './crm-demo-timeline';

const STAGE_W = 1180;
const STAGE_H = 720;
const START = { x: STAGE_W * 0.62, y: STAGE_H * 0.8 };
type Point = typeof START;

const ease = (t: number): number => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/** How much the fixed-size screen shrinks to fit its box; null until measured. */
function useStageScale(box: RefObject<HTMLElement | null>): number | null {
  const [scale, setScale] = useState<number | null>(null);
  useEffect(() => {
    const node = box.current;
    if (node === null) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry !== undefined) setScale(entry.contentRect.width / STAGE_W);
    });
    observer.observe(node);
    return () => {
      observer.disconnect();
    };
  }, [box]);
  return scale;
}

/** Where a target sits on the unscaled screen. A target out of sight keeps its last known spot. */
function locate(stage: HTMLElement, target: CursorTarget, known: Map<CursorTarget, Point>): Point {
  const element = target === 'start' ? null : stage.querySelector(`[data-target="${target}"]`);
  const box = stage.getBoundingClientRect();
  const scale = box.width / STAGE_W;
  if (element !== null && scale > 0) {
    const rect = element.getBoundingClientRect();
    const point = {
      x: (rect.left - box.left + Math.min(rect.width / 2, 56)) / scale,
      y: (rect.top - box.top + rect.height * 0.55) / scale,
    };
    if (point.x > 0 && point.x < STAGE_W && point.y > 0 && point.y < STAGE_H) {
      known.set(target, point);
      return point;
    }
  }
  return known.get(target) ?? START;
}

/** Moves the cursor after every render: positions come from the laid-out screen, not from state. */
function useCursor(stage: RefObject<HTMLDivElement | null>, frame: CrmFrame) {
  const cursor = useRef<HTMLDivElement>(null);
  const known = useRef(new Map<CursorTarget, Point>());
  useLayoutEffect(() => {
    const screen = stage.current;
    const pointer = cursor.current;
    if (screen === null || pointer === null) return;
    const { from, to, progress, pressed } = frame.cursor;
    // Once arrived the cursor stays put, even if its target slides away (the closing panel).
    const end = progress >= 1 && known.current.has(to) ? known.current.get(to) : undefined;
    const target = end ?? locate(screen, to, known.current);
    const origin = locate(screen, from, known.current);
    const t = ease(Math.min(1, progress));
    const x = origin.x + (target.x - origin.x) * t;
    const y = origin.y + (target.y - origin.y) * t;
    pointer.style.transform = `translate(${String(x)}px, ${String(y)}px) scale(${pressed ? '0.86' : '1'})`;
  });
  return cursor;
}

function Pointer({ pressed }: { pressed: boolean }): JSX.Element {
  return (
    <>
      {pressed ? (
        <span className="scrim-in absolute -top-3 -left-3 h-7 w-7 rounded-full bg-neutral-900/15" />
      ) : null}
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]"
      >
        <path
          d="M5 2.5v17.2l4.4-4.2 2.9 6.6 3-1.3-2.9-6.5h6.1z"
          fill="#111"
          stroke="#fff"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
    </>
  );
}

function Screen({
  frame,
  reducedMotion,
}: {
  frame: CrmFrame;
  reducedMotion: boolean;
}): JSX.Element {
  const stage = useRef<HTMLDivElement>(null);
  const cursor = useCursor(stage, frame);
  return (
    <div
      ref={stage}
      className="relative h-full w-full overflow-hidden bg-neutral-100 text-neutral-900"
    >
      <div className="flex h-9 items-center gap-2 border-b border-neutral-200/80 bg-neutral-200/50 px-4">
        {['bg-[#ff5f57]', 'bg-[#febc2e]', 'bg-[#28c840]'].map((color) => (
          <span key={color} className={`h-3 w-3 rounded-full ${color}`} />
        ))}
      </div>
      <div className="flex h-[calc(100%-2.25rem)]">
        <DemoSidebar />
        <ClientsList frame={frame} />
      </div>
      <ClientPanel frame={frame} />
      {reducedMotion ? null : (
        <div
          ref={cursor}
          className="pointer-events-none absolute top-0 left-0 z-50"
          style={{ transition: `transform ${String(DEMO_TICK_MS)}ms linear` }}
        >
          <Pointer pressed={frame.cursor.pressed} />
        </div>
      )}
    </div>
  );
}

export function CrmDemo(): JSX.Element {
  const box = useRef<HTMLDivElement>(null);
  const scale = useStageScale(box);
  const { now, done, reducedMotion, skipOrReplay } = useDemoClock(box, CRM_TIMELINE.end);
  const frame = crmFrameAt(now);

  return (
    <figure className="w-full max-w-[min(1180px,calc((100dvh-11rem)*1180/720))]">
      <figcaption className="sr-only">
        Ejemplo del CRM, en inglés. Llega una clienta nueva desde WhatsApp; el agente la busca, abre
        su ficha con los datos que juntó el asistente, revisa la conversación, la marca como
        cotizada y escribe una nota que se guarda sola.
      </figcaption>
      <div
        ref={box}
        aria-hidden="true"
        className="relative w-full overflow-hidden rounded-2xl border border-neutral-200 shadow-[0_28px_56px_-28px_rgb(20_20_22/0.35)]"
        style={{ aspectRatio: `${String(STAGE_W)} / ${String(STAGE_H)}` }}
      >
        <div
          className="absolute top-0 left-0 origin-top-left"
          style={{
            width: STAGE_W,
            height: STAGE_H,
            transform: `scale(${String(scale ?? 1)})`,
            visibility: scale === null ? 'hidden' : 'visible',
          }}
        >
          <Screen frame={frame} reducedMotion={reducedMotion} />
        </div>
      </div>
      {reducedMotion ? null : (
        <button
          type="button"
          onClick={skipOrReplay}
          className="press mx-auto mt-3 flex h-10 items-center rounded-full px-4 text-[13px] text-neutral-500 transition-colors hover:text-neutral-900 focus-visible:ring-2 focus-visible:ring-neutral-900/20 focus-visible:outline-none"
        >
          {done ? 'Ver de nuevo' : 'Saltar al final'}
        </button>
      )}
    </figure>
  );
}
