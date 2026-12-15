'use client';

// Single 44px Momento 2 row — priority glyph + 40x40 hit-area checkbox, client name button
// (opens ClientDrawer), status/reason pill, and compact right contact controls.
import type { JSX } from 'react';
import type { Tab } from '@/lib/crm/list-query';
import { REJECTED_PAYMENT_LABEL, REPORTED_CANCELLATION_LABEL } from '../policy-state-pill';
import { AttentionInfo } from './attention-info';
import { NAME_COLUMN, PolicyCell } from './attention-policy-cell';
import { RowContactActions, type PhoneSavedPayload } from './attention-row-actions';
import {
  followupStatusInfo,
  originalReasonLabel,
  pendingItemDetail,
  type QueueEntry,
} from './helpers';

export type { PhoneSavedPayload } from './attention-row-actions';

export interface AttentionRowProps {
  readonly entry: QueueEntry;
  readonly showReceiptDetail?: boolean | undefined;
  readonly isCue: boolean;
  readonly isCompleting: boolean;
  readonly isLeaving: boolean;
  readonly isEditingPhone: boolean;
  readonly readOnly: boolean;
  readonly casePath: string;
  readonly onToggle: (entry: QueueEntry) => void;
  readonly onOpenClient: (
    contactId: string,
    preferredTab?: Tab,
    policy?: { id: string | null; number: string | null; cancellation: boolean },
  ) => void;
  readonly onPrefetchClient: (contactId: string) => void;
  readonly onCue: (itemKey: string) => void;
  readonly onStartEditPhone: (itemKey: string) => void;
  readonly onCancelEditPhone: () => void;
  readonly onPhoneSaved: (payload: PhoneSavedPayload) => void;
  readonly onNotify: (message: string) => void;
}

function ToggleCheckbox(props: {
  readonly clientName: string;
  readonly state: 'pendiente' | 'contactado' | 'atendido';
  readonly checked: boolean;
  readonly isCue: boolean;
  readonly canToggle: boolean;
  readonly onClick: () => void;
}): JSX.Element {
  const ringClass = props.checked
    ? props.state === 'atendido'
      ? 'border-emerald-500 bg-emerald-500'
      : 'border-sky-500 bg-sky-500'
    : props.isCue
      ? 'border-sky-500 bg-white ring-4 ring-sky-500/20'
      : 'border-neutral-300 bg-white hover:border-sky-500';
  return (
    <button
      type="button"
      disabled={!props.canToggle}
      aria-pressed={props.checked}
      aria-label={
        props.checked
          ? `Devolver ${props.clientName} a pendientes`
          : `Marcar ${props.clientName} como contactado`
      }
      title={props.checked ? 'Devolver a pendientes' : 'Marcar como contactado'}
      onClick={props.onClick}
      className={`relative inline-flex h-[17px] w-[17px] shrink-0 items-center justify-center rounded-full border-[1.5px] transition-[border-color,background-color,box-shadow,transform] duration-150 after:absolute after:-inset-2.5 after:content-[''] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 ${ringClass}`}
    >
      <svg
        viewBox="0 0 12 12"
        aria-hidden
        className={`h-2.5 w-2.5 fill-none stroke-white stroke-[2.5] [stroke-linecap:round] [stroke-linejoin:round] transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.2,0,0,1)] ${
          props.checked ? 'scale-100 opacity-100' : 'scale-30 opacity-0'
        }`}
      >
        <path d="M2.2 6.4L4.8 9L9.8 3.2" />
      </svg>
    </button>
  );
}

function PriorityGlyph({ entry }: { readonly entry: QueueEntry }): JSX.Element {
  const toneClass =
    entry.status === 'atendido'
      ? 'bg-emerald-50 text-emerald-600'
      : entry.status === 'contactado'
        ? 'bg-sky-50 text-sky-600'
        : entry.origin === 'urgent'
          ? 'bg-red-50 text-red-600'
          : 'bg-amber-50 text-amber-600';
  const symbol =
    entry.status === 'atendido'
      ? '✓'
      : entry.status === 'contactado'
        ? '•'
        : entry.origin === 'urgent'
          ? '!'
          : '•';
  return (
    <span
      aria-hidden
      className={`inline-flex h-[15px] w-[15px] shrink-0 items-center justify-center rounded-[3.5px] text-[10.5px] font-bold ${toneClass}`}
    >
      {symbol}
    </span>
  );
}

function ClientNameCell(props: {
  readonly entry: QueueEntry;
  readonly detailLabel: string | null;
  readonly struck: boolean;
  readonly casePath: string;
  readonly onOpenClient: (
    contactId: string,
    preferredTab?: Tab,
    policy?: { id: string | null; number: string | null; cancellation: boolean },
  ) => void;
  readonly onPrefetchClient: (contactId: string) => void;
}): JSX.Element {
  const { item } = props.entry;
  const baseClass = `${NAME_COLUMN} truncate py-1 text-left text-[13.5px] font-medium tracking-[-0.006em] ${
    props.struck
      ? 'text-neutral-400 line-through'
      : 'text-neutral-900 hover:text-black hover:underline hover:decoration-neutral-300 hover:underline-offset-[3px]'
  }`;
  const label = (
    <>
      {item.clientName}
      {props.detailLabel === null ? null : (
        <span className="ml-1.5 text-xs font-normal text-neutral-400 tabular-nums">
          · {props.detailLabel}
        </span>
      )}
    </>
  );
  if (item.contactId !== null) {
    const contactId = item.contactId;
    return (
      <button
        type="button"
        onClick={() => {
          props.onOpenClient(contactId, 'cotizacion', {
            id: item.policyId,
            number: item.policyNumber ?? null,
            cancellation: item.category === 'cancelacion',
          });
        }}
        onPointerEnter={() => {
          props.onPrefetchClient(contactId);
        }}
        className={`${baseClass} cursor-pointer border-0 bg-transparent`}
      >
        {label}
      </button>
    );
  }
  if (item.conversationId !== undefined) {
    return (
      <a
        href={`${props.casePath}/${encodeURIComponent(item.conversationId)}`}
        className={baseClass}
      >
        {label}
      </a>
    );
  }
  return <span className={baseClass}>{label}</span>;
}

function StatusTag({ entry }: { readonly entry: QueueEntry }): JSX.Element {
  const { category, shortTag } = entry.item;
  if (entry.status === 'contactado') {
    const reason =
      category === 'rechazo' ? REJECTED_PAYMENT_LABEL : originalReasonLabel(entry.item);
    return (
      <AttentionInfo label={`Contactado · ${reason}`} text={followupStatusInfo(entry)}>
        <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-sky-50 py-0.5 pr-2 pl-1.5 text-[11.5px] font-medium text-sky-800 ring-1 ring-inset ring-sky-200/80 tabular-nums">
          <span aria-hidden className="h-[5.5px] w-[5.5px] rounded-full bg-sky-500" />
          {reason}
        </span>
      </AttentionInfo>
    );
  }
  const isDone = entry.status === 'atendido';
  const dotClass = isDone
    ? 'bg-emerald-500'
    : entry.item.tone === 'red'
      ? 'bg-red-500'
      : 'bg-amber-500';
  const text = isDone
    ? 'Atendido'
    : category === 'rechazo'
      ? REJECTED_PAYMENT_LABEL
      : category === 'cancelacion'
        ? REPORTED_CANCELLATION_LABEL
        : shortTag;
  return (
    <AttentionInfo label={text} text={followupStatusInfo(entry)}>
      <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-neutral-100 py-0.5 pr-2 pl-1.5 text-[11.5px] font-medium text-neutral-600 tabular-nums">
        <span aria-hidden className={`h-[5.5px] w-[5.5px] rounded-full ${dotClass}`} />
        {text}
      </span>
    </AttentionInfo>
  );
}

export function AttentionRow(props: AttentionRowProps): JSX.Element {
  const { entry, isCue, isCompleting, isLeaving, readOnly } = props;
  const checked = entry.status !== 'pendiente' || isCompleting;
  const canToggle = !readOnly && entry.item.contactId !== null && !isCompleting;
  // A cancellation's cause is not repeated beside the name (owner, 2026-12-14); the tag explains it.
  const detailLabel =
    entry.item.category === 'cancelacion'
      ? null
      : (entry.item.detail ??
        (props.showReceiptDetail === true ? pendingItemDetail(entry.item) : null));

  return (
    <li
      className={`group/row flex h-11 items-center gap-2.5 border-b border-neutral-100 bg-white px-5 transition-[background-color,opacity,transform] duration-200 ease-[var(--ease-fluid)] last:border-b-0 hover:bg-neutral-50 ${
        isLeaving ? '-translate-y-1 opacity-0' : 'translate-y-0 opacity-100'
      }`}
    >
      <PriorityGlyph entry={entry} />
      <ToggleCheckbox
        clientName={entry.item.clientName}
        state={entry.status}
        checked={checked}
        isCue={isCue}
        canToggle={canToggle}
        onClick={() => {
          if (canToggle) props.onToggle(entry);
        }}
      />
      <ClientNameCell
        entry={entry}
        detailLabel={detailLabel}
        struck={entry.status === 'atendido'}
        casePath={props.casePath}
        onOpenClient={props.onOpenClient}
        onPrefetchClient={props.onPrefetchClient}
      />
      <PolicyCell entry={entry} />
      <StatusTag entry={entry} />
      <RowContactActions {...props} />
    </li>
  );
}
