'use client';

// Interactive follow-up selector for one identifiable pending item inside the client drawer.
// Persists via setFollowupStatusAction and syncs immediately with the Por atender queue.
import { useState, type JSX } from 'react';
import { setFollowupStatusAction } from '@/app/(app)/clientes/carrier-actions';
import type { FollowupStatus } from '@/lib/crm/attention-queue';
import { AttentionInfo } from '../attention-v2/attention-info';
import {
  followupStatusInfo,
  originalReasonLabel,
  pendingItemDetail,
  type FollowupStatusPatch,
  type QueueEntry,
} from '../attention-v2/helpers';

const STATUS_OPTIONS: readonly { readonly value: FollowupStatus; readonly label: string }[] = [
  { value: 'pendiente', label: 'Pendiente' },
  { value: 'contactado', label: 'Contactado' },
  { value: 'atendido', label: 'Atendido' },
];

const SELECT_STYLE: Record<FollowupStatus, string> = {
  pendiente: 'border-neutral-200 bg-neutral-100 text-neutral-700 hover:border-neutral-300',
  contactado: 'border-sky-200 bg-sky-50 text-sky-800 hover:border-sky-300',
  atendido: 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:border-emerald-300',
};

const DOT_STYLE: Record<FollowupStatus, string> = {
  pendiente: 'bg-amber-500',
  contactado: 'bg-sky-500',
  atendido: 'bg-emerald-500',
};

function parseStatus(value: string): FollowupStatus | null {
  if (value === 'pendiente' || value === 'contactado' || value === 'atendido') return value;
  return null;
}

export function PolicyFollowupItem(props: {
  readonly entry: QueueEntry;
  readonly fallbackContactId: string;
  readonly showReason?: boolean | undefined;
  readonly agentId?: string | undefined;
  readonly onFollowupChange: (patch: FollowupStatusPatch) => void;
}): JSX.Element {
  const { entry, fallbackContactId, agentId, onFollowupChange } = props;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { item, status } = entry;
  const contactId = item.contactId ?? fallbackContactId;
  const reasonLabel = originalReasonLabel(item);
  const detail = pendingItemDetail(item);
  const folio =
    item.externalFolio !== undefined && item.externalFolio !== null && item.externalFolio !== ''
      ? `Recibo ${item.externalFolio.length > 6 ? `…${item.externalFolio.slice(-6)}` : item.externalFolio}`
      : null;
  const amount =
    item.amountSummary !== null && item.amountSummary !== '' ? item.amountSummary : null;
  const isUrgentPending = status === 'pendiente' && entry.origin === 'urgent';
  const dotClass = isUrgentPending ? 'bg-red-500' : DOT_STYLE[status];

  async function handleChange(nextRaw: string): Promise<void> {
    const nextStatus = parseStatus(nextRaw);
    if (nextStatus === null || nextStatus === status || saving) return;
    setError(null);
    setSaving(true);
    const previousPatch: FollowupStatusPatch = {
      itemKey: item.itemKey,
      status,
      contactedAt: item.contactedAt,
      resolvedAt: item.resolvedAt,
      snoozeUntil: item.snoozeUntil,
    };
    const nowIso = new Date().toISOString();
    onFollowupChange({
      itemKey: item.itemKey,
      status: nextStatus,
      contactedAt: nextStatus === 'pendiente' ? null : (item.contactedAt ?? nowIso),
      resolvedAt: nextStatus === 'atendido' ? nowIso : null,
      snoozeUntil: null,
    });

    const result = await setFollowupStatusAction({
      contactId,
      policyId: item.policyId,
      itemKey: item.itemKey,
      reason: item.category,
      status: nextStatus,
      ...(agentId === undefined ? {} : { agentId }),
    });
    setSaving(false);

    if (!result.ok) {
      onFollowupChange(previousPatch);
      setError(result.error);
      return;
    }
    onFollowupChange({
      itemKey: result.itemKey,
      status: result.status,
      contactedAt: result.contactedAt,
      resolvedAt: result.resolvedAt,
      snoozeUntil: result.snoozeUntil,
    });
  }

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            {amount !== null ? (
              <span
                className={`text-sm font-semibold tabular-nums ${
                  isUrgentPending ? 'text-red-900' : 'text-neutral-900'
                }`}
              >
                {amount}
              </span>
            ) : null}
            {props.showReason === true ? (
              <AttentionInfo label={reasonLabel} text={followupStatusInfo(entry)} align="left">
                <span
                  className={`text-xs font-medium underline decoration-dotted underline-offset-2 ${
                    isUrgentPending
                      ? 'text-red-700 decoration-red-300'
                      : 'text-neutral-700 decoration-neutral-300'
                  }`}
                >
                  {reasonLabel}
                </span>
              </AttentionInfo>
            ) : null}
          </div>
          {folio !== null ? (
            <p className="truncate text-[11.5px] text-neutral-500 tabular-nums">{folio}</p>
          ) : null}
        </div>
        <div className="relative inline-flex shrink-0 items-center">
          <span
            aria-hidden
            className={`pointer-events-none absolute left-2 h-1.5 w-1.5 rounded-full ${dotClass}`}
          />
          <select
            aria-label={`Seguimiento para ${reasonLabel}${detail === null ? '' : ` ${detail}`}`}
            value={status}
            disabled={saving}
            onChange={(event) => {
              void handleChange(event.target.value);
            }}
            className={`h-7 cursor-pointer appearance-none rounded-full border py-0.5 pr-6 pl-5 text-xs font-medium outline-none transition-[border-color,background-color,color,opacity] duration-150 focus-visible:ring-2 focus-visible:ring-sky-500/30 disabled:cursor-wait disabled:opacity-60 ${SELECT_STYLE[status]}`}
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <svg
            aria-hidden
            viewBox="0 0 12 12"
            width={10}
            height={10}
            className="pointer-events-none absolute right-2 fill-none stroke-current stroke-[1.8]"
          >
            <path d="M3 4.5 6 7.5 9 4.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      </div>
      {error === null ? null : (
        <p role="alert" className="text-[11px] text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
