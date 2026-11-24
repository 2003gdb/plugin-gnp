// Autosave timing: a change waits `delay` ms for the next one; only the last value is saved.
// `flush` saves a waiting value right away (the field lost focus, or the panel is closing).

export interface Debouncer<T> {
  schedule: (value: T) => void;
  flush: () => void;
  cancel: () => void;
  pending: () => boolean;
}

export function createDebouncer<T>(save: (value: T) => void, delay: number): Debouncer<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let waiting: { value: T } | undefined;

  function flush(): void {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    const next = waiting;
    waiting = undefined;
    if (next !== undefined) save(next.value);
  }

  return {
    schedule: (value) => {
      waiting = { value };
      if (timer !== undefined) clearTimeout(timer);
      timer = setTimeout(flush, delay);
    },
    flush,
    cancel: () => {
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
      waiting = undefined;
    },
    pending: () => waiting !== undefined,
  };
}
