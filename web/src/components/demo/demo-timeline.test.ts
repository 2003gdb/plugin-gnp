import { describe, expect, it } from 'vitest';
import { DEMO_MESSAGES } from './demo-script';
import type { DemoMessage } from './demo-script';
import { buildTimeline, frameAt } from './demo-timeline';

const chat: readonly DemoMessage[] = [
  { kind: 'text', from: 'customer', time: '9:41', text: 'Hi there, I need a quote' },
  { kind: 'text', from: 'assistant', time: '9:41', text: 'Continue?', buttons: ['Yes', 'No'] },
  { kind: 'text', from: 'customer', time: '9:42', text: 'Yes', tapped: true },
];
const timeline = buildTimeline(chat);
const beat = (index: number): { start: number; show: number } => {
  const found = timeline.beats[index];
  if (found === undefined) throw new Error(`no beat ${String(index)}`);
  return found;
};

describe('buildTimeline', () => {
  it('starts each message after the one before has shown', () => {
    timeline.beats.forEach((current, index) => {
      expect(current.show).toBeGreaterThan(current.start);
      if (index > 0) expect(current.start).toBeGreaterThan(beat(index - 1).show);
    });
  });

  it('ends when the last message shows', () => {
    expect(timeline.end).toBe(beat(2).show);
  });
});

describe('frameAt', () => {
  it('shows nothing at the start', () => {
    expect(frameAt(chat, timeline, 0)).toEqual({
      shown: 0,
      typing: false,
      draft: '',
      pressed: null,
    });
  });

  it('types the customer draft before sending it', () => {
    const middle = beat(0).start + (beat(0).show - beat(0).start) / 3;
    const frame = frameAt(chat, timeline, middle);
    expect(frame.shown).toBe(0);
    expect(frame.draft.length).toBeGreaterThan(0);
    expect(frame.draft.length).toBeLessThan('Hi there, I need a quote'.length);
  });

  it('holds the full draft just before sending', () => {
    expect(frameAt(chat, timeline, beat(0).show - 1).draft).toBe('Hi there, I need a quote');
  });

  it('shows typing before an assistant message', () => {
    const frame = frameAt(chat, timeline, beat(1).start + 1);
    expect(frame).toEqual({ shown: 1, typing: true, draft: '', pressed: null });
  });

  it('presses the chosen button before the reply appears', () => {
    const frame = frameAt(chat, timeline, beat(2).start + 1);
    expect(frame).toEqual({ shown: 2, typing: false, draft: '', pressed: 'Yes' });
  });

  it('shows every message with nothing pending at the end', () => {
    expect(frameAt(chat, timeline, timeline.end)).toEqual({
      shown: 3,
      typing: false,
      draft: '',
      pressed: null,
    });
  });
});

describe('DEMO_MESSAGES', () => {
  it('answers each tapped reply with a button of the message before it', () => {
    DEMO_MESSAGES.forEach((message, index) => {
      if (message.kind !== 'text' || message.tapped !== true) return;
      const previous = DEMO_MESSAGES[index - 1];
      expect(previous?.kind === 'text' ? previous.buttons : undefined).toContain(message.text);
    });
  });

  it('keeps buttons within WhatsApp limits: at most 3, 20 characters each', () => {
    for (const message of DEMO_MESSAGES) {
      if (message.kind !== 'text' || message.buttons === undefined) continue;
      expect(message.buttons.length).toBeLessThanOrEqual(3);
      for (const label of message.buttons) expect(label.length).toBeLessThanOrEqual(20);
    }
  });

  it('starts with the customer, as the assistant only answers customers who write first', () => {
    expect(DEMO_MESSAGES[0]?.from).toBe('customer');
  });
});
