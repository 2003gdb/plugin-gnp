'use client';

// Optimistic follow-up toggle choreography (200ms check -> 160ms slide-out -> server status update)
// with rollback on failure, 5s undo callback, and 1 -> 0 celebration trigger.
// In Por atender, checking marks an item as `contactado` (blue); unchecking restores `pendiente`.
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { setFollowupStatusAction } from '@/app/(app)/clientes/carrier-actions';
import { trackFollowupChange } from '@/lib/analytics/followup-event';
import type { FollowupStatus } from '@/lib/crm/attention-queue';
import { mexicoToday } from '@/lib/crm/carrier-status';
import {
  applyFollowupStatus,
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

function addKey(set: ReadonlySet<string>, key: string): ReadonlySet<string> {
  return new Set(set).add(key);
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

async function persistFollowupStatus(params: {
  readonly entry: QueueEntry;
  readonly previousStatus: FollowupStatus;
  readonly nextStatus: FollowupStatus;
  readonly setEntries: Dispatch<SetStateAction<QueueEntry[]>>;
  readonly showToast: (message: string, undo?: () => void) => void;
}): Promise<void> {
  const { entry, previousStatus, nextStatus, setEntries, showToast } = params;
  if (entry.item.contactId === null) return;
  const result = await setFollowupStatusAction({
    contactId: entry.item.contactId,
    policyId: entry.item.policyId,
    itemKey: entry.item.itemKey,
    reason: entry.item.category,
    status: nextStatus,
  });
  if (!result.ok) {
    setEntries((prev) =>
      applyFollowupStatus(prev, {
        itemKey: entry.item.itemKey,
        status: previousStatus,
        contactedAt: entry.item.contactedAt,
        resolvedAt: entry.item.resolvedAt,
        snoozeUntil: entry.item.snoozeUntil,
      }),
    );
    showToast(result.error);
    return;
  }
  trackFollowupChange({
    from: previousStatus,
    to: result.status,
    reason: entry.item.category,
    origin: entry.origin,
  });
  setEntries((prev) =>
    applyFollowupStatus(prev, {
      itemKey: result.itemKey,
      status: result.status,
      contactedAt: result.contactedAt,
      resolvedAt: result.resolvedAt,
      snoozeUntil: result.snoozeUntil,
    }),
  );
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

  const commitContacted = useCallback(
    (entry: QueueEntry, prevUrgentPending: number): void => {
      const key = entry.item.itemKey;
      const nowIso = new Date().toISOString();
      setCompleting((s) => removeKey(s, key));
      setLeaving((s) => removeKey(s, key));
      clearCue(key);
      setEntries((prev) =>
        applyFollowupStatus(prev, {
          itemKey: key,
          status: 'contactado',
          contactedAt: nowIso,
          resolvedAt: null,
          snoozeUntil: null,
        }),
      );
      maybeCelebrate(entry, prevUrgentPending, onBurst);
      showToast(`${firstNameOf(entry.item.clientName)} contactado`, () => {
        setEntries((prev) =>
          applyFollowupStatus(prev, {
            itemKey: key,
            status: 'pendiente',
            contactedAt: null,
            resolvedAt: null,
            snoozeUntil: null,
          }),
        );
        void persistFollowupStatus({
          entry,
          previousStatus: 'contactado',
          nextStatus: 'pendiente',
          setEntries,
          showToast,
        });
      });
      void persistFollowupStatus({
        entry,
        previousStatus: 'pendiente',
        nextStatus: 'contactado',
        setEntries,
        showToast,
      });
    },
    [clearCue, onBurst, setEntries, showToast],
  );

  const toggle = useCallback(
    (entry: QueueEntry): void => {
      const key = entry.item.itemKey;
      if (entry.status !== 'pendiente') {
        const prevStatus = entry.status;
        setEntries((prev) =>
          applyFollowupStatus(prev, {
            itemKey: key,
            status: 'pendiente',
            contactedAt: null,
            resolvedAt: null,
            snoozeUntil: null,
          }),
        );
        void persistFollowupStatus({
          entry,
          previousStatus: prevStatus,
          nextStatus: 'pendiente',
          setEntries,
          showToast,
        });
        return;
      }
      const prevUrgentPending = computeUrgentProgress(entries).urgentPending;
      if (prefersReducedMotion()) {
        commitContacted(entry, prevUrgentPending);
        return;
      }
      setCompleting((s) => addKey(s, key));
      schedule(() => {
        setLeaving((s) => addKey(s, key));
      }, LEAVE_DELAY_MS);
      schedule(() => {
        commitContacted(entry, prevUrgentPending);
      }, COMMIT_DELAY_MS);
    },
    [commitContacted, entries, schedule, setEntries, showToast],
  );

  return { completing, leaving, toggle };
}
