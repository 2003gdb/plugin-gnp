'use client';

// Autosave for one field: typing saves 1 s after the last key; `now` saves at once (selects, chips,
// dates). A change still waiting is saved when the field unmounts (panel closed) or the tab hides.
import { useEffect, useRef } from 'react';
import { createDebouncer } from '@/lib/autosave';
import type { Debouncer } from '@/lib/autosave';
import { useSave } from './save-status';

type Result = { ok: true } | { ok: false; error: string };

export const AUTOSAVE_DELAY = 1000;

export interface Autosave<T> {
  schedule: (value: T) => void;
  flush: () => void;
  now: (value: T) => void;
}

export function useAutosave<T>(commit: (value: T) => Promise<Result>): Autosave<T> {
  const save = useSave();
  const commitRef = useRef(commit);
  const saveRef = useRef(save);
  const debouncer = useRef<Debouncer<T>>(null);

  useEffect(() => {
    commitRef.current = commit;
    saveRef.current = save;
  });

  // Created after mount: fields only change from events, which come after it.
  useEffect(() => {
    const d = createDebouncer<T>((value) => {
      void saveRef.current(() => commitRef.current(value));
    }, AUTOSAVE_DELAY);
    debouncer.current = d;
    function onHide(): void {
      if (document.visibilityState === 'hidden') d.flush();
    }
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      d.flush();
    };
  }, []);

  return {
    schedule: (value) => debouncer.current?.schedule(value),
    flush: () => debouncer.current?.flush(),
    now: (value) => {
      debouncer.current?.cancel();
      void save(() => commit(value));
    },
  };
}
