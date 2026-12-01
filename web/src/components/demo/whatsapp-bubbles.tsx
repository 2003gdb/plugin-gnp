// WhatsApp-style message bubbles for the /demo animation. Pure markup: no state, no timers.
import type { JSX, ReactNode } from 'react';
import type { DemoMessage, DocumentMessage, TextMessage } from './demo-script';

const INK = 'text-[#111b21]';
const BUBBLE = `relative rounded-[7.5px] text-[14.2px] leading-[19px] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] ${INK}`;
const COLOR = { out: 'bg-[#d9fdd3]', in: 'bg-white' } as const;

/** The little corner that points at the sender, on the first bubble of a run. */
function Tail({ out }: { out: boolean }): JSX.Element {
  const shadow = out
    ? 'M5.188 1H0v11.193l6.467-8.625C7.526 2.156 6.958 1 5.188 1z'
    : 'M1.533 3.568 8 12.193V1H2.812C1.042 1 .474 2.156 1.533 3.568z';
  const shape = out
    ? 'M5.188 0H0v11.193l6.467-8.625C7.526 1.156 6.958 0 5.188 0z'
    : 'M1.533 2.568 8 11.193V0H2.812C1.042 0 .474 1.156 1.533 2.568z';
  return (
    <svg
      viewBox="0 0 8 13"
      className={`absolute top-0 h-[13px] w-2 ${out ? '-right-2 text-[#d9fdd3]' : '-left-2 text-white'}`}
    >
      <path opacity=".13" d={shadow} />
      <path fill="currentColor" d={shape} />
    </svg>
  );
}

/** Blue double check: read. */
function ReadTicks(): JSX.Element {
  return (
    <svg viewBox="0 0 16 11" className="h-[11px] w-4 fill-none stroke-[#53bdeb] stroke-[1.4]">
      <path d="M1 5.6 4.2 8.8 10.6 1.4M6.6 8.2l.6.6 6.4-7.4" strokeLinecap="round" />
    </svg>
  );
}

/** Time (and ticks on sent messages), pinned to the bubble's bottom right after a spacer. */
function Meta({ time, out }: { time: string; out: boolean }): JSX.Element {
  return (
    <>
      <span className={`inline-block ${out ? 'w-[68px]' : 'w-[46px]'}`} />
      <span className="absolute right-[7px] bottom-[3px] flex items-center gap-[3px] text-[11px] leading-[15px] text-[#667781]">
        {time}
        {out ? <ReadTicks /> : null}
      </span>
    </>
  );
}

/** `*bold*` and `[link]`, the only markup the script uses. */
function RichText({ text }: { text: string }): JSX.Element {
  const parts = text.split(/(\*[^*\n]+\*|\[[^\]\n]+\])/);
  return (
    <>
      {parts.map((part, index) => {
        if (/^\*.+\*$/.test(part)) return <strong key={index}>{part.slice(1, -1)}</strong>;
        if (/^\[.+\]$/.test(part)) {
          return (
            <span key={index} className="text-[#027eb5]">
              {part.slice(1, -1)}
            </span>
          );
        }
        return part;
      })}
    </>
  );
}

/** WhatsApp reply buttons: full-width rows under the text, blue label, gray while pressed. */
function ReplyButtons({
  labels,
  pressed,
}: {
  labels: readonly string[];
  pressed: string | null;
}): JSX.Element {
  return (
    <div className="mt-[6px] -mx-[7px] -mb-[8px]">
      {labels.map((label) => (
        <div
          key={label}
          className={`flex h-[38px] items-center justify-center gap-1.5 border-t border-[#e9edef] text-[14px] font-medium text-[#027eb5] transition-colors duration-150 ${
            label === pressed ? 'bg-[#e9edef]' : ''
          }`}
        >
          <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 fill-current">
            <path d="M6.5 4V1L1 6.5 6.5 12V9c4 0 6.8 1.3 8.5 4.5C14.3 9 12 5 6.5 4z" />
          </svg>
          {label}
        </div>
      ))}
    </div>
  );
}

function TextBubble({
  message,
  out,
  pressed,
  corner,
}: {
  message: TextMessage;
  out: boolean;
  pressed: string | null;
  corner: string;
}): JSX.Element {
  const { buttons } = message;
  return (
    <div
      className={`${BUBBLE} ${out ? COLOR.out : COLOR.in} ${corner} max-w-[85%] overflow-hidden px-[7px] pt-[6px] pb-[8px] ${buttons === undefined ? '' : 'w-[85%]'}`}
    >
      <span className="whitespace-pre-line">
        <RichText text={message.text} />
      </span>
      {buttons === undefined ? (
        <Meta time={message.time} out={out} />
      ) : (
        <>
          <span className="mt-0.5 block text-right text-[11px] leading-[15px] text-[#667781]">
            {message.time}
          </span>
          <ReplyButtons labels={buttons} pressed={pressed} />
        </>
      )}
    </div>
  );
}

/** A made-up vehicle registration card, drawn instead of a photo. */
function ImageBubble({ time, corner }: { time: string; corner: string }): JSX.Element {
  return (
    <div className={`${BUBBLE} ${COLOR.out} ${corner} p-[3px]`}>
      <div className="relative flex aspect-[1.58] w-[200px] flex-col gap-1.5 overflow-hidden rounded-[5px] bg-gradient-to-br from-[#eef2f6] via-[#dde6ef] to-[#c9d6e3] p-3">
        <span className="text-[7px] font-semibold tracking-[0.12em] text-[#4b5d70]">
          VEHICLE REGISTRATION
        </span>
        <span className="h-[3px] w-24 rounded-full bg-[#4b5d70]/30" />
        <span className="h-[3px] w-32 rounded-full bg-[#4b5d70]/25" />
        <span className="h-[3px] w-20 rounded-full bg-[#4b5d70]/25" />
        <span className="mt-auto w-fit rounded-[3px] border border-[#4b5d70]/40 bg-white/70 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[#2f3d4c]">
          MXA-482-C
        </span>
        <span className="absolute top-3 right-3 h-9 w-9 rounded-full border-2 border-[#4b5d70]/20" />
        <span className="absolute right-0 bottom-0 left-0 h-8 bg-gradient-to-t from-black/35 to-transparent" />
        <span className="absolute right-[6px] bottom-[4px] flex items-center gap-[3px] text-[11px] text-white">
          {time}
          <ReadTicks />
        </span>
      </div>
    </div>
  );
}

function DocumentBubble({
  message,
  corner,
}: {
  message: DocumentMessage;
  corner: string;
}): JSX.Element {
  return (
    <div className={`${BUBBLE} ${COLOR.in} ${corner} w-[240px] p-[3px] pb-[18px]`}>
      <div className="flex items-center gap-2.5 rounded-[6px] bg-[#f5f6f6] px-2.5 py-2.5">
        <span className="flex h-[34px] w-[27px] shrink-0 items-end justify-center rounded-[3px] bg-[#e5252a] pb-1 text-[8px] font-bold text-white">
          PDF
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[13.5px]">{message.name}</span>
          <span className="block text-[11.5px] text-[#667781]">{message.detail}</span>
        </span>
      </div>
      <Meta time={message.time} out={false} />
    </div>
  );
}

export function TypingBubble({ tail }: { tail: boolean }): JSX.Element {
  return (
    <Row out={false} tail={tail}>
      <div
        className={`${BUBBLE} ${COLOR.in} ${tail ? 'rounded-tl-none' : ''} flex h-[34px] items-center gap-1 px-3`}
      >
        {[0, 1, 2].map((dot) => (
          <span
            key={dot}
            className="typing-dot h-[7px] w-[7px] rounded-full bg-[#8696a0]"
            style={{ animationDelay: `${String(dot * 160)}ms` }}
          />
        ))}
      </div>
    </Row>
  );
}

function Row({
  out,
  tail,
  children,
}: {
  out: boolean;
  tail: boolean;
  children: ReactNode;
}): JSX.Element {
  return (
    <li
      className={`bubble-in relative flex flex-col ${out ? 'items-end' : 'items-start'} ${tail ? 'mt-2.5' : 'mt-[3px]'}`}
      style={{ transformOrigin: out ? '100% 100%' : '0% 100%' }}
    >
      <div className={`relative flex w-full flex-col ${out ? 'items-end' : 'items-start'}`}>
        {tail ? <Tail out={out} /> : null}
        {children}
      </div>
    </li>
  );
}

export function MessageRow({
  message,
  tail,
  pressed,
}: {
  message: DemoMessage;
  tail: boolean;
  pressed: string | null;
}): JSX.Element {
  const out = message.from === 'customer';
  // The tail replaces the bubble's top corner on its side.
  const corner = tail ? (out ? 'rounded-tr-none' : 'rounded-tl-none') : '';
  return (
    <Row out={out} tail={tail}>
      {message.kind === 'text' ? (
        <TextBubble message={message} out={out} pressed={pressed} corner={corner} />
      ) : null}
      {message.kind === 'image' ? <ImageBubble time={message.time} corner={corner} /> : null}
      {message.kind === 'document' ? <DocumentBubble message={message} corner={corner} /> : null}
    </Row>
  );
}
