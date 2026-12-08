'use client';

// Optimistic follow-up completion choreography (200ms strike -> 160ms slide-out -> server toggle)
// with rollback on failure, 5s undo callback, and 1 -> 0 celebration trigger.
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { toggleFollowupAction } from '@/app/(app)/clientes/carrier-actions';
import { mexicoToday } from '@/lib/crm/carrier-status';
import {
  computeUrgentProgress,
  firstNameOf,
  markCelebrationFired,
  shouldTriggerCelebration,
  type QueueEntry,
} from './helpers';

const LEAVE_DELAY_MS = 200;
const COMMIT_DELAY_MS = 360;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function removeKey(set: ReadonlySet<string>, key: string): ReadonlySet<string> {
  const next = new Set(set);
  next.delete(key);
  return next;
}

function updateDoneState(
  setEntries: Dispatch<SetStateAction<QueueEntry[]>>,
  itemKey: string,
  done: boolean,
): void {
  setEntries((prev) => prev.map((row) => (row.item.itemKey === itemKey ? { ...row, done } : row)));
}

function maybeCelebrate(entry: QueueEntry, prevUrgentPending: number, onBurst: () => void): void {
  const nextUrgentPending =
    entry.origin === 'urgent' ? Math.max(0, prevUrgentPending - 1) : prevUrgentPending;
  const today = mexicoToday();
  const storage = typeof window !== 'undefined' ? window.sessionStorage : null;
  if (
    shouldTriggerCelebration({
      prevUrgentPending,
      nextUrgentPending,
      today,
      reducedMotion: prefersReducedMotion(),
      storage,
    })
  ) {
    markCelebrationFired(today, storage);
    onBurst();
  }
}

async function persistFollowupToggle(params: {
  readonly entry: QueueEntry;
  readonly nextDone: boolean;
  readonly setEntries: Dispatch<SetStateAction<QueueEntry[]>>;
  readonly showToast: (message: string, undo?: () => void) => void;
}): Promise<void> {
  const { entry, nextDone, setEntries, showToast } = params;
  if (entry.item.contactId === null) return;
  const result = await toggleFollowupAction({
    contactId: entry.item.contactId,
    policyId: entry.item.policyId,
    itemKey: entry.item.itemKey,
    reason: entry.item.category,
    done: nextDone,
    snoozeDays: entry.item.suggestedSnoozeDays,
  });
  if (!result.ok) {
    updateDoneState(setEntries, entry.item.itemKey, !nextDone);
    showToast(result.error);
  }
}

function addKey(set: ReadonlySet<string>, key: string): ReadonlySet<string> {
  return new Set(set).add(key);
}

function useTimerRegistry(): (callback: () => void, delayMs: number) => void {
  const timersRef = useRef<number[]>([]);
  useEffect(
    () => () => {
      for (const id of timersRef.current) window.clearTimeout(id);
      timersRef.current = [];
    },
    [],
  );
  return useCallback((callback: () => void, delayMs: number) => {
    timersRef.current.push(window.setTimeout(callback, delayMs));
  }, []);
}

export function useQueueToggle(params: {
  readonly entries: readonly QueueEntry[];
  readonly setEntries: Dispatch<SetStateAction<QueueEntry[]>>;
  readonly onBurst: () => void;
  readonly showToast: (message: string, undo?: () => void) => void;
  readonly clearCue: (itemKey: string) => void;
}): {
  readonly completing: ReadonlySet<string>;
  readonly leaving: ReadonlySet<string>;
  readonly toggle: (entry: QueueEntry) => void;
} {
  const { entries, setEntries, onBurst, showToast, clearCue } = params;
  const [completing, setCompleting] = useState<ReadonlySet<string>>(() => new Set());
  const [leaving, setLeaving] = useState<ReadonlySet<string>>(() => new Set());
  const schedule = useTimerRegistry();

  const commitDone = useCallback(
    (entry: QueueEntry, prevUrgentPending: number): void => {
      const key = entry.item.itemKey;
      setCompleting((s) => removeKey(s, key));
      setLeaving((s) => removeKey(s, key));
      clearCue(key);
      updateDoneState(setEntries, key, true);
      maybeCelebrate(entry, prevUrgentPending, onBurst);
      showToast(`${firstNameOf(entry.item.clientName)} atendido`, () => {
        updateDoneState(setEntries, key, false);
        void persistFollowupToggle({ entry, nextDone: false, setEntries, showToast });
      });
      void persistFollowupToggle({ entry, nextDone: true, setEntries, showToast });
    },
    [clearCue, onBurst, setEntries, showToast],
  );

  const toggle = useCallback(
    (entry: QueueEntry): void => {
      const key = entry.item.itemKey;
      if (entry.done) {
        updateDoneState(setEntries, key, false);
        void persistFollowupToggle({ entry, nextDone: false, setEntries, showToast });
        return;
      }
      const prevUrgentPending = computeUrgentProgress(entries).urgentPending;
      if (prefersReducedMotion()) {
        commitDone(entry, prevUrgentPending);
        return;
      }
      setCompleting((s) => addKey(s, key));
      schedule(() => {
        setLeaving((s) => addKey(s, key));
      }, LEAVE_DELAY_MS);
      schedule(() => {
        commitDone(entry, prevUrgentPending);
      }, COMMIT_DELAY_MS);
    },
    [commitDone, entries, schedule, setEntries, showToast],
  );

  return { completing, leaving, toggle };
}
