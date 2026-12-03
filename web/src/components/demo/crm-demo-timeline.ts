// The /demo/crm script: a list of steps (wait, Sofia arrives, move the cursor, click, type) laid on
// one clock. Everything on screen is derived from the clock, so skip and replay only move it.
import { DEMO_NOTE, DEMO_SEARCH } from './crm-demo-data';
import type { DemoStage } from './crm-demo-data';

/** Places the cursor goes to; the page marks each with data-target. */
export type CursorTarget =
  | 'start'
  | 'search'
  | 'row'
  | 'tab-conversation'
  | 'tab-details'
  | 'stage'
  | 'stage-quoted'
  | 'notes'
  | 'close';

export type CrmStep =
  | { kind: 'wait'; ms: number }
  | { kind: 'arrive' }
  | { kind: 'move'; to: CursorTarget; ms: number }
  | { kind: 'click' }
  | { kind: 'type'; field: 'search' | 'note'; text: string; msPerChar: number };

export interface CrmFrame {
  readonly arrived: boolean;
  /** Sofia's row was just added: it is highlighted for a moment. */
  readonly fresh: boolean;
  readonly search: string;
  readonly focus: 'search' | 'note' | null;
  readonly panel: boolean;
  readonly tab: 'details' | 'conversation';
  readonly menu: boolean;
  readonly stage: DemoStage;
  readonly note: string;
  readonly save: 'idle' | 'saving' | 'saved';
  readonly cursor: {
    readonly from: CursorTarget;
    readonly to: CursorTarget;
    readonly progress: number;
    readonly pressed: boolean;
  };
}

const CLICK_MS = 260;
const FRESH_MS = 2600;
const SAVING_MS = 700;

export const CRM_STEPS: readonly CrmStep[] = [
  { kind: 'wait', ms: 900 },
  { kind: 'arrive' },
  { kind: 'wait', ms: 1400 },
  { kind: 'move', to: 'search', ms: 900 },
  { kind: 'click' },
  { kind: 'type', field: 'search', text: DEMO_SEARCH, msPerChar: 110 },
  { kind: 'wait', ms: 500 },
  { kind: 'move', to: 'row', ms: 700 },
  { kind: 'click' },
  { kind: 'wait', ms: 2000 },
  { kind: 'move', to: 'tab-conversation', ms: 700 },
  { kind: 'click' },
  { kind: 'wait', ms: 2800 },
  { kind: 'move', to: 'tab-details', ms: 600 },
  { kind: 'click' },
  { kind: 'wait', ms: 500 },
  { kind: 'move', to: 'stage', ms: 700 },
  { kind: 'click' },
  { kind: 'wait', ms: 800 },
  { kind: 'move', to: 'stage-quoted', ms: 700 },
  { kind: 'click' },
  { kind: 'wait', ms: 1000 },
  { kind: 'move', to: 'notes', ms: 700 },
  { kind: 'click' },
  { kind: 'type', field: 'note', text: DEMO_NOTE, msPerChar: 42 },
  { kind: 'wait', ms: 1500 },
  { kind: 'move', to: 'close', ms: 800 },
  { kind: 'click' },
  { kind: 'wait', ms: 2800 },
];

function durationOf(step: CrmStep): number {
  switch (step.kind) {
    case 'wait':
    case 'move':
      return step.ms;
    case 'arrive':
      return 0;
    case 'click':
      return CLICK_MS;
    case 'type':
      return step.text.length * step.msPerChar;
  }
}

function buildSpans(steps: readonly CrmStep[]): { start: number; end: number }[] {
  let cursor = 0;
  return steps.map((step) => {
    const span = { start: cursor, end: cursor + durationOf(step) };
    cursor = span.end;
    return span;
  });
}

const SPANS = buildSpans(CRM_STEPS);
export const CRM_TIMELINE = { spans: SPANS, end: SPANS.at(-1)?.end ?? 0 };

type Working = {
  -readonly [K in keyof Omit<CrmFrame, 'fresh' | 'save' | 'cursor'>]: CrmFrame[K];
};
interface Clock {
  arriveAt: number | null;
  saveAt: number | null;
  from: CursorTarget;
  to: CursorTarget;
  progress: number;
  pressed: boolean;
}

/** What a finished click on the target does. */
function applyClick(state: Working, clock: Clock, end: number): void {
  switch (clock.to) {
    case 'search':
      state.focus = 'search';
      return;
    case 'row':
      state.panel = true;
      state.tab = 'details';
      state.focus = null;
      return;
    case 'tab-conversation':
      state.tab = 'conversation';
      return;
    case 'tab-details':
      state.tab = 'details';
      return;
    case 'stage':
      state.menu = true;
      return;
    case 'stage-quoted':
      state.stage = 'quoted';
      state.menu = false;
      clock.saveAt = end;
      return;
    case 'notes':
      state.focus = 'note';
      return;
    case 'close':
      state.panel = false;
      state.search = '';
      state.focus = null;
      return;
    case 'start':
      return;
  }
}

function applyStep(input: {
  step: CrmStep;
  span: { start: number; end: number };
  now: number;
  state: Working;
  clock: Clock;
}): void {
  const { step, span, now, state, clock } = input;
  const done = now >= span.end;
  switch (step.kind) {
    case 'wait':
      return;
    case 'arrive':
      state.arrived = true;
      clock.arriveAt = span.end;
      return;
    case 'move':
      clock.from = clock.to;
      clock.to = step.to;
      clock.progress = done ? 1 : (now - span.start) / step.ms;
      return;
    case 'click':
      clock.pressed = !done;
      if (done) applyClick(state, clock, span.end);
      return;
    case 'type': {
      const typed = Math.min(step.text.length, Math.floor((now - span.start) / step.msPerChar));
      state[step.field] = step.text.slice(0, typed);
      if (done && step.field === 'note') clock.saveAt = span.end;
      return;
    }
  }
}

export function crmFrameAt(now: number): CrmFrame {
  const state: Working = {
    arrived: false,
    search: '',
    focus: null,
    panel: false,
    tab: 'details',
    menu: false,
    stage: 'ready',
    note: '',
  };
  const clock: Clock = {
    arriveAt: null,
    saveAt: null,
    from: 'start',
    to: 'start',
    progress: 1,
    pressed: false,
  };
  CRM_STEPS.forEach((step, index) => {
    const span = SPANS[index];
    if (span !== undefined && now >= span.start) applyStep({ step, span, now, state, clock });
  });
  const { arriveAt, saveAt } = clock;
  const save = saveAt === null ? 'idle' : now - saveAt < SAVING_MS ? 'saving' : 'saved';
  return {
    ...state,
    fresh: arriveAt !== null && now - arriveAt < FRESH_MS,
    save,
    cursor: { from: clock.from, to: clock.to, progress: clock.progress, pressed: clock.pressed },
  };
}
