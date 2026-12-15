'use client';

// "Marcar como cancelada" beside "Marcar como contactado" on a cancellation follow-up in the policy
// card (owner, 2026-12-14): confirms the policy is cancelled without opening any tab. A confirmed
// cancellation is a normal case, so the follow-up closes as Atendido. César picks why it was cancelled
// (owner, 2026-12-15): Finanzas discounts commission only when prima goes back to the client.
import { useCallback, useRef, useState, type JSX } from 'react';
import { setFollowupStatusAction } from '@/app/(app)/clientes/carrier-actions';
import type { FollowupStatus } from '@/lib/crm/attention-queue';
import { suggestedCancelCause } from '@/lib/crm/cancellation-cause';
import type { QueueEntry } from '../attention-v2/helpers';
import type { UndoToastController } from '../attention-v2/undo-toast';
import { useContactEditing } from '../contact-editing';
import { CancelCauseMenu } from './cancel-cause-menu';

export function canMarkPolicyCancelled(entry: QueueEntry): boolean {
  return (
    entry.item.category === 'cancelacion' &&
    entry.status !== 'atendido' &&
    entry.item.policyId !== null
  );
}

export function MarkCancelledButton(props: {
  readonly entry: QueueEntry;
  readonly contactId: string;
  readonly policyUpdatedAt: string;
  readonly agentId?: string | undefined;
  readonly showToast: UndoToastController['show'] | undefined;
}): JSX.Element | null {
  const { entry, contactId, policyUpdatedAt, agentId, showToast } = props;
  const editing = useContactEditing();
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);
  const busy = useRef(false);
  const close = useCallback(() => {
    setOpen(false);
  }, []);
  const { policyId, itemKey } = entry.item;
  if (editing.readOnly || policyId === null) return null;
  const target = { entity: 'policy' as const, id: policyId, updatedAt: policyUpdatedAt };

  // The policy field goes through the card's own editor (it patches the card and keeps its stamp);
  // the follow-up closes or reopens beside it.
  const setFollowup = async (status: FollowupStatus): Promise<boolean> => {
    const result = await setFollowupStatusAction({
      contactId,
      policyId,
      itemKey,
      reason: entry.item.category,
      status,
      ...(agentId === undefined ? {} : { agentId }),
    });
    return result.ok;
  };
  // Saving the field also hides this alert from the queue and, on undo, brings it back (clients-view).
  async function undo(): Promise<void> {
    const field = await editing.saveRow(target, 'cancelled', 'false');
    if (field.ok) await editing.saveRow(target, 'cancel_cause', '');
    const followup = await setFollowup(entry.status);
    if (!field.ok || !followup) showToast?.('No se pudo deshacer. Intenta de nuevo.');
  }

  // Cause first, then the flag; any step failing puts back what was saved.
  async function save(cause: string): Promise<boolean> {
    const why = await editing.saveRow(target, 'cancel_cause', cause);
    if (!why.ok) return false;
    const field = await editing.saveRow(target, 'cancelled', 'true');
    if (field.ok && (await setFollowup('atendido'))) return true;
    if (field.ok) await editing.saveRow(target, 'cancelled', 'false');
    await editing.saveRow(target, 'cancel_cause', '');
    return false;
  }

  async function run(cause: string): Promise<void> {
    if (busy.current) return;
    busy.current = true;
    setOpen(false);
    setSaving(true);
    try {
      if (!(await save(cause))) {
        showToast?.('No se pudo marcar como cancelada. Intenta de nuevo.');
        return;
      }
      showToast?.('Póliza marcada como cancelada', () => {
        void undo();
      });
    } catch {
      showToast?.('No se pudo marcar como cancelada. Intenta de nuevo.');
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        aria-disabled={saving}
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => {
          if (!saving) setOpen((v) => !v);
        }}
        className="press inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-md border border-neutral-200 bg-white px-2.5 py-1 text-left text-xs font-semibold text-neutral-700 hover:border-red-300 hover:bg-red-50 hover:text-red-800 focus-visible:outline-2 aria-disabled:cursor-wait aria-expanded:border-red-300 aria-expanded:bg-red-50 aria-expanded:text-red-800"
      >
        <svg
          width={12}
          height={12}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <circle cx="12" cy="12" r="9" />
          <path d="m9 9 6 6m0-6-6 6" />
        </svg>
        Marcar como cancelada
      </button>
      {open ? (
        <CancelCauseMenu
          suggested={suggestedCancelCause(entry.item.detail)}
          onPick={(cause) => {
            void run(cause);
          }}
          onClose={close}
        />
      ) : null}
    </div>
  );
}
