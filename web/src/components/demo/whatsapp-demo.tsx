'use client';

// The /demo page: a phone that plays a whole WhatsApp conversation, from the customer's first
// message to the agent's quote. It starts when it comes into view; "skip" jumps to the end.
// With reduced motion, the finished chat shows at once.
import { useRef } from 'react';
import type { JSX } from 'react';
import { useDemoClock } from './demo-clock';
import { DEMO_MESSAGES } from './demo-script';
import { buildTimeline, frameAt } from './demo-timeline';
import { MessageRow, TypingBubble } from './whatsapp-bubbles';
import { ChatHeader, Composer } from './whatsapp-chrome';

const TIMELINE = buildTimeline(DEMO_MESSAGES);

/** Tail on the first bubble after the other side spoke (assistant and agent share a side). */
const startsRun = (index: number): boolean =>
  index === 0 ||
  (DEMO_MESSAGES[index]?.from === 'customer') !== (DEMO_MESSAGES[index - 1]?.from === 'customer');

export function WhatsAppDemo(): JSX.Element {
  const phone = useRef<HTMLDivElement>(null);
  const { now, done, reducedMotion, skipOrReplay } = useDemoClock(phone, TIMELINE.end);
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
          className="flex h-[600px] flex-col overflow-hidden rounded-[45px] bg-[#efeae2] lg:h-[min(680px,calc(100dvh-12rem))]"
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
