import { describe, expect, it, vi } from 'vitest';
import { createUndoToastController, type ToastNotice } from './undo-toast';

function createFakeTimers() {
  let nextId = 1;
  const scheduled = new Map<number, () => void>();
  const cancelled: number[] = [];
  const delays: number[] = [];
  return {
    scheduled,
    cancelled,
    delays,
    schedule: (callback: () => void, delayMs: number): number => {
      const id = nextId;
      nextId += 1;
      delays.push(delayMs);
      scheduled.set(id, callback);
      return id;
    },
    cancel: (timerId: number): void => {
      cancelled.push(timerId);
      scheduled.delete(timerId);
    },
    fireAll: (): void => {
      const callbacks = [...scheduled.values()];
      scheduled.clear();
      for (const callback of callbacks) callback();
    },
  };
}

describe('createUndoToastController', () => {
  it('clears the notice and timer before invoking undo once outside any state updater', () => {
    const timers = createFakeTimers();
    const events: string[] = [];
    const seenNotices: (ToastNotice | null)[] = [];
    const undo = vi.fn(() => {
      events.push('undo');
    });
    const controller = createUndoToastController({
      onChange: (next) => {
        // Must receive a plain value, never a functional updater that could re-run in Strict Mode.
        expect(typeof next).not.toBe('function');
        seenNotices.push(next);
        events.push(next === null ? 'clear' : `show:${String(next.id)}`);
      },
      schedule: timers.schedule,
      cancel: timers.cancel,
    });

    controller.show('Sofía atendido', undo);
    expect(timers.scheduled.size).toBe(1);
    expect(timers.delays).toEqual([5000]);

    controller.runUndo();
    controller.runUndo();

    expect(undo).toHaveBeenCalledTimes(1);
    expect(timers.cancelled).toEqual([1]);
    expect(timers.scheduled.size).toBe(0);
    expect(events).toEqual(['show:1', 'clear', 'undo', 'clear']);
    expect(seenNotices[0]?.message).toBe('Sofía atendido');
    expect(seenNotices[1]).toBeNull();
  });

  it('auto-dismisses after timeout and clears the pending undo callback', () => {
    const timers = createFakeTimers();
    const undo = vi.fn();
    let latest: ToastNotice | null = null;
    const controller = createUndoToastController({
      onChange: (next) => {
        latest = next;
      },
      schedule: timers.schedule,
      cancel: timers.cancel,
    });

    controller.show('Ana atendido', undo);
    expect(latest).not.toBeNull();

    timers.fireAll();
    expect(latest).toBeNull();

    controller.runUndo();
    expect(undo).not.toHaveBeenCalled();
  });

  it('cancels the previous timer and replaces undo when a new notice is shown', () => {
    const timers = createFakeTimers();
    const firstUndo = vi.fn();
    const secondUndo = vi.fn();
    const controller = createUndoToastController({
      onChange: vi.fn(),
      schedule: timers.schedule,
      cancel: timers.cancel,
    });

    controller.show('Primero', firstUndo);
    controller.show('Segundo', secondUndo);
    expect(timers.cancelled).toEqual([1]);

    controller.runUndo();
    expect(firstUndo).not.toHaveBeenCalled();
    expect(secondUndo).toHaveBeenCalledTimes(1);
    expect(timers.cancelled).toEqual([1, 2]);
  });

  it('runNext closes the notice, stops the timer and runs the next action once', () => {
    const timers = createFakeTimers();
    const onChange = vi.fn();
    const run = vi.fn();
    const undo = vi.fn();
    const controller = createUndoToastController({
      onChange,
      schedule: timers.schedule,
      cancel: timers.cancel,
    });

    controller.show('Prima corregido', undo, { label: 'Siguiente: Vigencia →', run });
    controller.runNext();
    controller.runNext();

    expect(run).toHaveBeenCalledTimes(1);
    expect(undo).not.toHaveBeenCalled();
    expect(timers.cancelled).toEqual([1]);
    expect(onChange).toHaveBeenLastCalledWith(null);
  });
});
