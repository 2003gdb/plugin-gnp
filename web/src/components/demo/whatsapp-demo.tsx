'use client';

// The /demo page: a phone that plays a whole WhatsApp conversation, from the customer's first
// message to the agent's quote. It starts when it comes into view; "skip" jumps to the end.
// With reduced motion, the finished chat shows at once.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { JSX, RefObject } from 'react';
import { DEMO_MESSAGES } from './demo-script';
import { buildTimeline, frameAt } from './demo-timeline';
import { MessageRow, TypingBubble } from './whatsapp-bubbles';
import { ChatHeader, Composer } from './whatsapp-chrome';

const TICK_MS = 50;
const TIMELINE = buildTimeline(DEMO_MESSAGES);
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

/** Tail on the first bubble after the other side spoke (assistant and agent share a side). */
const startsRun = (index: number): boolean =>
  index === 0 ||
  (DEMO_MESSAGES[index]?.from === 'customer') !== (DEMO_MESSAGES[index - 1]?.from === 'customer');

interface DemoClock {
  readonly now: number;
  readonly done: boolean;
  readonly reducedMotion: boolean;
  /** Skip to the end while playing; start over once done. */
  readonly skipOrReplay: () => void;
}

/** Runs the demo clock once the phone is in view; reduced motion pins it to the end. */
function useDemoClock(phone: RefObject<HTMLElement | null>): DemoClock {
  const seen = useSeen(phone);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    prefersReducedMotion,
    serverReducedMotion,
  );
  const [clock, setClock] = useState(0);
  const now = reducedMotion ? TIMELINE.end : clock;
  const done = now >= TIMELINE.end;

  useEffect(() => {
    if (!seen || done) return;
    const timer = window.setInterval(() => {
      setClock((current) => Math.min(current + TICK_MS, TIMELINE.end));
    }, TICK_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, [seen, done]);

  const skipOrReplay = (): void => {
    setClock(done ? 0 : TIMELINE.end);
  };
  return { now, done, reducedMotion, skipOrReplay };
}

export function WhatsAppDemo(): JSX.Element {
  const phone = useRef<HTMLDivElement>(null);
  const { now, done, reducedMotion, skipOrReplay } = useDemoClock(phone);
  const frame = frameAt(DEMO_MESSAGES, TIMELINE, now);
  const typingStartsRun = DEMO_MESSAGES[frame.shown - 1]?.from === 'customer';

  return (
    <figure className="mx-auto w-full max-w-[360px]">
      <figcaption className="sr-only">
        Ejemplo de conversación en WhatsApp, en inglés. Un cliente pide seguro para su auto; el
        asistente pide el aviso de privacidad, los datos del auto, la cobertura y una foto de la
        tarjeta de circulación, confirma el resumen y pasa el caso al agente, que envía la
        cotización.
      </figcaption>
      <div
        ref={phone}
        className="rounded-[54px] bg-[#1c1c1f] p-[9px] shadow-[0_28px_56px_-28px_rgb(20_20_22/0.45)]"
      >
        <div
          aria-hidden="true"
          className="flex h-[600px] flex-col overflow-hidden rounded-[45px] bg-[#efeae2] lg:h-[min(680px,calc(100dvh-8rem))]"
        >
          <ChatHeader typing={frame.typing} />
          <div className="wa-wallpaper flex min-h-0 flex-1 flex-col-reverse overflow-y-auto [scrollbar-width:none]">
            <ol className="mb-auto flex flex-col px-3 pt-3 pb-2">
              <li className="mb-1 self-center rounded-[7.5px] bg-white px-3 py-1 text-[12px] font-medium text-[#54656f] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]">
                Today
              </li>
              {DEMO_MESSAGES.slice(0, frame.shown).map((message, index) => (
                <MessageRow
                  // The script never reorders: its position is its identity.
                  key={index}
                  message={message}
                  tail={startsRun(index)}
                  pressed={index === frame.shown - 1 ? frame.pressed : null}
                />
              ))}
              {frame.typing ? <TypingBubble tail={typingStartsRun} /> : null}
            </ol>
          </div>
          <Composer draft={frame.draft} />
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
