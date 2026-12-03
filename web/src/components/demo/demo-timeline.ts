// The demo's clock: every message gets a start (typing dots, a draft being typed, or a button press)
// and a moment it shows. Everything on screen is derived from one number, so "skip" and "replay" only
// move that number.
import type { DemoMessage } from './demo-script';

export interface Beat {
  readonly start: number;
  readonly show: number;
}

export interface Timeline {
  readonly beats: readonly Beat[];
  readonly end: number;
}

export interface Frame {
  readonly shown: number;
  readonly typing: boolean;
  readonly draft: string;
  readonly pressed: string | null;
}

const FIRST_PAUSE_MS = 800;
const PER_CHAR_TYPED_MS = 32;
const SEND_MS = 250;
const PRESS_MS = 500;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

const lengthOf = (message: DemoMessage): number =>
  message.kind === 'text' ? message.text.length : 40;

/** Pause before a message starts: time to read what came before it. */
function pauseBefore(message: DemoMessage, previous: DemoMessage | undefined): number {
  if (previous === undefined) return FIRST_PAUSE_MS;
  if (message.from === 'customer') return clamp(lengthOf(previous) * 22, 900, 2400);
  if (previous.from === 'customer') return 700;
  // The agent takes over from the assistant later on.
  return message.from === previous.from ? 350 : 2000;
}

/** How long the visible lead-in lasts before the message shows. */
function leadIn(message: DemoMessage): number {
  if (message.from !== 'customer') {
    return message.kind === 'text' ? clamp(message.text.length * 15, 700, 1600) : 1100;
  }
  if (message.kind !== 'text') return 300;
  if (message.tapped === true) return PRESS_MS;
  return clamp(message.text.length * PER_CHAR_TYPED_MS, 600, 1800) + SEND_MS;
}

export function buildTimeline(messages: readonly DemoMessage[]): Timeline {
  const beats: Beat[] = [];
  let cursor = 0;
  messages.forEach((message, index) => {
    const start = cursor + pauseBefore(message, messages[index - 1]);
    const show = start + leadIn(message);
    beats.push({ start, show });
    cursor = show;
  });
  return { beats, end: cursor };
}

export function frameAt(
  messages: readonly DemoMessage[],
  timeline: Timeline,
  clock: number,
): Frame {
  const shown = timeline.beats.filter((beat) => beat.show <= clock).length;
  const idle: Frame = { shown, typing: false, draft: '', pressed: null };
  const next = messages[shown];
  const beat = timeline.beats[shown];
  if (next === undefined || beat === undefined || clock < beat.start) return idle;
  if (next.from !== 'customer') return { ...idle, typing: true };
  if (next.kind !== 'text') return idle;
  if (next.tapped === true) return { ...idle, pressed: next.text };
  const progress = Math.min(1, (clock - beat.start) / (beat.show - beat.start - SEND_MS));
  return { ...idle, draft: next.text.slice(0, Math.ceil(progress * next.text.length)) };
}
