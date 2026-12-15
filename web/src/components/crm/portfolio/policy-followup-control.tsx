'use client';

// Follow-up controls for an identifiable task inside the client drawer.
// Persists via setFollowupStatusAction and syncs immediately with the Por atender queue.
import { useLayoutEffect, useRef, useState, type JSX } from 'react';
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
import type { UndoToastController } from '../attention-v2/undo-toast';
import { CheckIcon } from '../icons';
import { canMarkPolicyCancelled, MarkCancelledButton } from './policy-cancel-button';

const STATUS_LABEL: Record<FollowupStatus, string> = {
  pendiente: 'Pendiente',
  contactado: 'Contactado',
  atendido: 'Atendido',
};

const NEXT_STEP: Record<FollowupStatus, { status: FollowupStatus; label: string }> = {
  pendiente: { status: 'contactado', label: 'Marcar como contactado' },
  contactado: { status: 'atendido', label: 'Marcar como atendido' },
  atendido: { status: 'pendiente', label: 'Reabrir seguimiento' },
};

const STATUS_TEXT: Record<FollowupStatus, string> = {
  pendiente: 'text-neutral-900',
  contactado: 'text-[#2c557b]',
  atendido: 'text-[#325941]',
};

const STATUS_OPTIONS = Object.entries(STATUS_LABEL);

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
  readonly direct?: boolean | undefined;
  readonly showToast?: UndoToastController['show'] | undefined;
  readonly agentId?: string | undefined;
  readonly policyUpdatedAt?: string | undefined;
  readonly onFollowupChange: (patch: FollowupStatusPatch) => void;
}): JSX.Element {
  const { entry, fallbackContactId, agentId, onFollowupChange, showToast } = props;
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const advanceRef = useRef<HTMLButtonElement>(null);
  const latestEntry = useRef(entry);
  useLayoutEffect(() => {
    latestEntry.current = entry;
  }, [entry]);
  const [error, setError] = useState<string | null>(null);
  const { item, status } = entry;
  const contactId = item.contactId ?? fallbackContactId;
  const reasonLabel = originalReasonLabel(item);
  const detail = pendingItemDetail(item);
  const folio =
    item.externalFolio !== undefined && item.externalFolio !== null && item.externalFolio !== ''
      ? `Recibo ${item.externalFolio}`
      : null;
  const amount =
    item.amountSummary !== null && item.amountSummary !== '' ? item.amountSummary : null;
  const isUrgentPending = status === 'pendiente' && entry.origin === 'urgent';
  const dotClass = isUrgentPending ? 'bg-red-500' : DOT_STYLE[status];

  async function handleChange(nextStatus: FollowupStatus, allowUndo: boolean): Promise<void> {
    const { item, status } = latestEntry.current;
    if (nextStatus === status || savingRef.current) return;
    savingRef.current = true;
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

    try {
      const result = await setFollowupStatusAction({
        contactId,
        policyId: item.policyId,
        itemKey: item.itemKey,
        reason: item.category,
        status: nextStatus,
        ...(agentId === undefined ? {} : { agentId }),
      });
      if (!result.ok) {
        onFollowupChange(previousPatch);
        setError(result.error);
        return;
      }

      const applied: FollowupStatusPatch = {
        itemKey: result.itemKey,
        status: result.status,
        contactedAt: result.contactedAt,
        resolvedAt: result.resolvedAt,
        snoozeUntil: result.snoozeUntil,
      };
      onFollowupChange(applied);
      if (allowUndo) {
        showToast?.(`Guardado como ${STATUS_LABEL[applied.status].toLowerCase()}`, () => {
          const current = latestEntry.current;
          const button = advanceRef.current;
          if (
            button === null ||
            current.status !== applied.status ||
            current.item.contactedAt !== applied.contactedAt ||
            current.item.resolvedAt !== applied.resolvedAt ||
            current.item.snoozeUntil !== applied.snoozeUntil
          )
            return;
          button.focus({ preventScroll: true });
          void handleChange(status, false);
        });
      }
    } catch {
      onFollowupChange(previousPatch);
      setError('No se pudo guardar el seguimiento. Intenta de nuevo.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  const next = NEXT_STEP[status];

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div className="min-w-0 space-y-0.5">
          {props.direct === true ? (
            <h3
              aria-live="polite"
              className={`flex items-center gap-1 text-[13px] font-semibold ${STATUS_TEXT[status]}`}
            >
              {status === 'pendiente' ? null : (
                <span key={status} aria-hidden="true" className="bubble-in [&>svg]:size-3.5">
                  <CheckIcon />
                </span>
              )}
              {STATUS_LABEL[status]}
            </h3>
          ) : null}
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            {amount !== null ? (
              <span
                className={`text-sm font-semibold tabular-nums ${
                  isUrgentPending && props.direct !== true ? 'text-red-900' : 'text-neutral-900'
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
            <p className="break-all text-[11.5px] text-neutral-500 tabular-nums">{folio}</p>
          ) : null}
        </div>
        {props.direct === true ? (
          <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
            {canMarkPolicyCancelled(entry) && props.policyUpdatedAt !== undefined ? (
              <MarkCancelledButton
                entry={entry}
                contactId={contactId}
                policyUpdatedAt={props.policyUpdatedAt}
                agentId={agentId}
                showToast={showToast}
              />
            ) : null}
            <button
              ref={advanceRef}
              type="button"
              aria-label={`${next.label} · ${folio ?? reasonLabel}`}
              aria-disabled={saving}
              onClick={() => {
                void handleChange(next.status, true);
              }}
              className="press inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 text-left text-xs font-semibold text-slate-800 hover:border-slate-400 hover:bg-slate-100 focus-visible:outline-2 aria-disabled:cursor-wait"
            >
              {status === 'atendido' ? null : (
                <span
                  aria-hidden="true"
                  className="size-3.5 shrink-0 rounded-full border border-[#798898] bg-white"
                />
              )}
              {next.label}
            </button>
          </div>
        ) : (
          <FollowupSelect
            label={`Seguimiento para ${reasonLabel}${detail === null ? '' : ` ${detail}`}`}
            status={status}
            saving={saving}
            dotClass={dotClass}
            onChange={(value) => {
              void handleChange(value, false);
            }}
          />
        )}
      </div>
      {error === null ? null : (
        <p role="alert" className="text-[11px] text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

function FollowupSelect({
  label,
  status,
  saving,
  dotClass,
  onChange,
}: {
  readonly label: string;
  readonly status: FollowupStatus;
  readonly saving: boolean;
  readonly dotClass: string;
  readonly onChange: (status: FollowupStatus) => void;
}): JSX.Element {
  return (
    <div className="relative inline-flex shrink-0 items-center">
      <span
        aria-hidden
        className={`pointer-events-none absolute left-2 h-1.5 w-1.5 rounded-full ${dotClass}`}
      />
      <select
        aria-label={label}
        value={status}
        disabled={saving}
        onChange={(event) => {
          const parsed = parseStatus(event.target.value);
          if (parsed !== null) onChange(parsed);
        }}
        className={`h-7 cursor-pointer appearance-none rounded-full border py-0.5 pr-6 pl-5 text-xs font-medium outline-none transition-[border-color,background-color,color,opacity] duration-150 focus-visible:ring-2 focus-visible:ring-sky-500/30 disabled:cursor-wait disabled:opacity-60 ${SELECT_STYLE[status]}`}
      >
        {STATUS_OPTIONS.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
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
  );
}
