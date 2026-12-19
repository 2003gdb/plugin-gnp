import type { JSX } from 'react';
import { REJECTED_PAYMENT_LABEL, REPORTED_CANCELLATION_LABEL } from '../policy-state-pill';
import { AttentionInfo } from './attention-info';
import { followupStatusInfo, originalReasonLabel, type QueueEntry } from './helpers';

export function AttentionPriorityGlyph({ entry }: { readonly entry: QueueEntry }): JSX.Element {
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

export function AttentionStatusTag({
  entry,
  insideButton = false,
}: {
  entry: QueueEntry;
  insideButton?: boolean;
}): JSX.Element {
  const { category, shortTag, tone } = entry.item;
  const contacted = entry.status === 'contactado';
  const done = entry.status === 'atendido';
  const dot = contacted
    ? 'bg-sky-500'
    : done
      ? 'bg-emerald-500'
      : tone === 'red'
        ? 'bg-red-500'
        : 'bg-amber-500';
  const text = contacted
    ? originalReasonLabel(entry.item)
    : done
      ? 'Atendido'
      : category === 'rechazo' && shortTag === 'Rechazo'
        ? REJECTED_PAYMENT_LABEL
        : category === 'cancelacion'
          ? REPORTED_CANCELLATION_LABEL
          : shortTag;
  const color = contacted
    ? 'bg-sky-50 text-sky-800 ring-1 ring-inset ring-sky-200/80'
    : 'bg-neutral-100 text-neutral-600';
  const wrap = insideButton ? 'max-w-full whitespace-normal' : 'shrink-0 whitespace-nowrap';
  const badge = (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full py-0.5 pr-2 pl-1.5 text-[11.5px] font-medium tabular-nums ${wrap} ${color}`}
    >
      <span aria-hidden className={`size-[5.5px] shrink-0 rounded-full ${dot}`} />
      {text}
    </span>
  );
  return insideButton ? (
    badge
  ) : (
    <AttentionInfo
      label={contacted ? `Contactado · ${text}` : text}
      text={followupStatusInfo(entry)}
    >
      {badge}
    </AttentionInfo>
  );
}
