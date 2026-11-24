import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDebouncer } from './autosave';

describe('createDebouncer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('saves only the last value, once the changes stop for the delay', () => {
    const save = vi.fn();
    const d = createDebouncer(save, 1000);
    d.schedule('a');
    vi.advanceTimersByTime(600);
    d.schedule('ab');
    vi.advanceTimersByTime(999);
    expect(save).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(save).toHaveBeenCalledExactlyOnceWith('ab');
    expect(d.pending()).toBe(false);
  });

  it('flush saves a waiting value now, and does nothing when nothing waits', () => {
    const save = vi.fn();
    const d = createDebouncer(save, 1000);
    d.flush();
    expect(save).not.toHaveBeenCalled();
    d.schedule('x');
    d.flush();
    expect(save).toHaveBeenCalledExactlyOnceWith('x');
    vi.advanceTimersByTime(2000);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('cancel drops a waiting value', () => {
    const save = vi.fn();
    const d = createDebouncer(save, 1000);
    d.schedule('x');
    d.cancel();
    vi.advanceTimersByTime(2000);
    expect(save).not.toHaveBeenCalled();
  });
});
