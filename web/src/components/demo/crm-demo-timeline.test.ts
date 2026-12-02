import { describe, expect, it } from 'vitest';
import { DEMO_NOTE, DEMO_SEARCH } from './crm-demo-data';
import { CRM_STEPS, CRM_TIMELINE, crmFrameAt } from './crm-demo-timeline';
import type { CrmStep } from './crm-demo-timeline';

/** When the nth step matching `match` ends. */
function endOf(match: (step: CrmStep) => boolean, nth = 0): number {
  const index = CRM_STEPS.map((step, i) => (match(step) ? i : -1)).filter((i) => i >= 0)[nth];
  const span = index === undefined ? undefined : CRM_TIMELINE.spans[index];
  if (span === undefined) throw new Error('no such step');
  return span.end;
}
const clickOn = (target: string) => (step: CrmStep) => step.kind === 'move' && step.to === target;
const afterClick = (target: string): number => {
  const moveEnd = endOf(clickOn(target));
  const next = CRM_TIMELINE.spans.find((span) => span.start === moveEnd);
  if (next === undefined) throw new Error('no click after move');
  return next.end + 1;
};

describe('crmFrameAt', () => {
  it('starts on the table without Sofia and with the panel closed', () => {
    const frame = crmFrameAt(0);
    expect(frame.arrived).toBe(false);
    expect(frame.panel).toBe(false);
    expect(frame.search).toBe('');
  });

  it('shows Sofia arriving as a fresh row', () => {
    const frame = crmFrameAt(endOf((step) => step.kind === 'arrive') + 1);
    expect(frame.arrived).toBe(true);
    expect(frame.fresh).toBe(true);
  });

  it('types the search one letter at a time', () => {
    const typeEnd = endOf((step) => step.kind === 'type' && step.field === 'search');
    expect(crmFrameAt(typeEnd - 150).search.length).toBeLessThan(DEMO_SEARCH.length);
    expect(crmFrameAt(typeEnd).search).toBe(DEMO_SEARCH);
  });

  it('opens the panel on the details tab after clicking Sofia', () => {
    const frame = crmFrameAt(afterClick('row'));
    expect(frame.panel).toBe(true);
    expect(frame.tab).toBe('details');
  });

  it('switches to the conversation tab', () => {
    expect(crmFrameAt(afterClick('tab-conversation')).tab).toBe('conversation');
  });

  it('marks Sofia as quoted and saves', () => {
    const at = afterClick('stage-quoted');
    expect(crmFrameAt(at).stage).toBe('quoted');
    expect(crmFrameAt(at).menu).toBe(false);
    expect(crmFrameAt(at).save).toBe('saving');
    expect(crmFrameAt(at + 2000).save).toBe('saved');
  });

  it('ends with the panel closed, the search cleared, the note written and Sofia quoted', () => {
    const frame = crmFrameAt(CRM_TIMELINE.end);
    expect(frame).toMatchObject({
      arrived: true,
      fresh: false,
      panel: false,
      search: '',
      stage: 'quoted',
      note: DEMO_NOTE,
      menu: false,
    });
    expect(frame.cursor.progress).toBe(1);
  });

  it('moves the cursor smoothly from one target to the next', () => {
    const moveEnd = endOf(clickOn('search'));
    const halfway = crmFrameAt(moveEnd - 300).cursor;
    expect(halfway.to).toBe('search');
    expect(halfway.progress).toBeGreaterThan(0);
    expect(halfway.progress).toBeLessThan(1);
  });
});
