'use client';

// Discreet freshness trigger beside "+ Nuevo cliente": shows last upload date and opens the upload modal.
import type { JSX } from 'react';
import type { UploadFreshness } from '@/lib/crm/attention-queue';
import { MEXICO_TIME_ZONE } from '@/lib/crm/carrier-status';

const dayMonthFormatter = new Intl.DateTimeFormat('es-MX', {
  timeZone: MEXICO_TIME_ZONE,
  day: 'numeric',
  month: 'short',
});

function formatUploadDay(iso: string): string {
  return dayMonthFormatter.format(new Date(iso)).replace(/\.$/, '');
}

export function UploadFreshnessButton({
  freshness,
  onOpen,
}: {
  readonly freshness: UploadFreshness;
  readonly onOpen: () => void;
}): JSX.Element {
  const anyStale = freshness.byCarrier.some((c) => c.isStale) || freshness.isStale;
  const dotClass =
    freshness.lastUploadAt === null
      ? 'bg-neutral-400'
      : anyStale
        ? 'bg-amber-500'
        : 'bg-emerald-500';

  const perCarrier = freshness.byCarrier
    .map((c) => `${c.label} ${formatUploadDay(c.lastUploadAt)}`)
    .join(' · ');
  const label =
    freshness.lastUploadAt === null
      ? 'Subir datos'
      : `${perCarrier !== '' ? perCarrier : formatUploadDay(freshness.lastUploadAt)} · Actualizar`;

  const staleLabels = freshness.byCarrier.filter((c) => c.isStale).map((c) => c.label);
  const title =
    freshness.lastUploadAt === null
      ? 'Subir reportes de aseguradora'
      : staleLabels.length > 0
        ? `${staleLabels.join(' y ')}: última carga hace más de 7 días · Subir reportes`
        : 'Subir nuevos reportes';

  return (
    <button
      type="button"
      title={title}
      onClick={onOpen}
      className="press inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-neutral-500 transition-[background-color,color,transform] duration-150 hover:bg-neutral-100 hover:text-neutral-900"
    >
      <span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotClass}`} />
      <span className="tabular-nums">{label}</span>
    </button>
  );
}
