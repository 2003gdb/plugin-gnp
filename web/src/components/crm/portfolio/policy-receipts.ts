// Pure helpers for displaying carrier-reported receipts and payment labels in the Pólizas tab.
import type { PolicyCarrierReceipt } from '@/lib/crm/portfolio-types';

export type ReceiptDisplayKind =
  | 'rechazado'
  | 'exigible'
  | 'conflicto_pago'
  | 'por_confirmar'
  | 'proximo'
  | 'pagado'
  | 'cancelado';

export interface ReceiptDisplayRow {
  readonly key: string;
  readonly kind: ReceiptDisplayKind;
  readonly badge: string;
  readonly folioLabel: string;
  readonly dateLabel: string | null;
  readonly amountLabel: string | null;
  /** Hover explanation for the badge, when the badge alone is not enough. */
  readonly hint: string | null;
}

const MXN = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  minimumFractionDigits: 2,
});

export function formatCentavos(centavos: number | null, currency = 'MXN'): string | null {
  if (centavos === null) return null;
  if (currency === 'MXN' || currency === '') return MXN.format(centavos / 100);
  return `${MXN.format(centavos / 100)} ${currency}`;
}

export function formatShortDateMx(iso: string | null): string | null {
  if (iso === null || iso === '') return null;
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('es-MX', {
    timeZone: 'UTC',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatDayMonthMx(iso: string | null): string | null {
  if (iso === null || iso === '') return null;
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('es-MX', {
    timeZone: 'UTC',
    day: '2-digit',
    month: 'short',
  });
}

export function classifyReceipt(r: PolicyCarrierReceipt): ReceiptDisplayKind {
  if (r.reportKind === 'unconfirmed_payment') return 'por_confirmar';
  if (r.reportKind === 'paid_receipts' || r.carrierStatus === 'pagado') {
    return r.pendingAfterPaid === true ? 'conflicto_pago' : 'pagado';
  }
  if (r.reportKind === 'cancelled_receipts' || r.carrierStatus === 'cancelado') return 'cancelado';
  if (r.carrierStatus === 'rechazado') return 'rechazado';
  if (r.carrierStatus === 'pendiente_exigible') return 'exigible';
  return 'proximo';
}

const KIND_ORDER: Record<ReceiptDisplayKind, number> = {
  rechazado: 0,
  exigible: 1,
  conflicto_pago: 2,
  por_confirmar: 3,
  proximo: 4,
  pagado: 5,
  cancelado: 6,
};

const KIND_BADGE: Record<ReceiptDisplayKind, string> = {
  rechazado: 'Rechazado',
  exigible: 'Pendiente exigible',
  conflicto_pago: 'Pagado · revisar',
  por_confirmar: 'Pago por confirmar',
  proximo: 'Próximo',
  pagado: 'Pagado',
  cancelado: 'Cancelado',
};

const KIND_HINT: Partial<Record<ReceiptDisplayKind, string>> = {
  conflicto_pago:
    'Apareció como pagado, pero volvió a salir pendiente en un reporte posterior. Confírmalo en el portal de la aseguradora.',
  por_confirmar:
    'Ya no aparece en los recibos pendientes de la aseguradora ni en los pagados. Probablemente se pagó; confírmalo en su portal.',
};

function receiptDateLabel(r: PolicyCarrierReceipt, kind: ReceiptDisplayKind): string | null {
  if ((kind === 'pagado' || kind === 'conflicto_pago') && r.paidOn !== null) {
    const d = formatShortDateMx(r.paidOn);
    return d === null ? null : `pagado ${d}`;
  }
  if (kind === 'cancelado' && r.cancelledOn !== null) {
    const d = formatShortDateMx(r.cancelledOn);
    return d === null ? null : `cancelado ${d}`;
  }
  if (r.periodStart !== null && r.periodEnd !== null) {
    const a = formatDayMonthMx(r.periodStart);
    const b = formatDayMonthMx(r.periodEnd);
    if (a !== null && b !== null) return `${a} – ${b}`;
  }
  return formatShortDateMx(r.periodStart ?? r.periodEnd);
}

/** Formats and orders carrier receipts: actionable first, then upcoming, then paid/cancelled newest first. */
export function buildReceiptHistory(
  receipts: readonly PolicyCarrierReceipt[] | undefined,
): readonly ReceiptDisplayRow[] {
  if (receipts === undefined || receipts.length === 0) return [];
  const decorated = receipts.map((r) => {
    const kind = classifyReceipt(r);
    const sortDate = r.paidOn ?? r.cancelledOn ?? r.periodStart ?? r.periodEnd ?? '';
    return { r, kind, sortDate };
  });
  decorated.sort((a, b) => {
    const byKind = KIND_ORDER[a.kind] - KIND_ORDER[b.kind];
    if (byKind !== 0) return byKind;
    // Upcoming receipts: earliest due first; paid/cancelled: newest first.
    return a.kind === 'proximo'
      ? a.sortDate.localeCompare(b.sortDate)
      : b.sortDate.localeCompare(a.sortDate);
  });
  return decorated.map(({ r, kind }) => {
    return {
      key: `${r.reportKind}:${r.externalFolio}`,
      kind,
      badge: KIND_BADGE[kind],
      folioLabel: `Recibo ${r.externalFolio}`,
      dateLabel: receiptDateLabel(r, kind),
      amountLabel: formatCentavos(r.amountCentavos, r.currency),
      hint: KIND_HINT[kind] ?? null,
    };
  });
}

/** Picks the earliest upcoming non-urgent pending receipt to show as "Próximo pago" on calm policies. */
export function nextUpcomingReceipt(receipts: readonly PolicyCarrierReceipt[] | undefined): {
  readonly amountLabel: string;
  readonly dateLabel: string | null;
  readonly isAutoDebit: boolean;
} | null {
  if (receipts === undefined || receipts.length === 0) return null;
  const upcoming = receipts
    .filter((r) => classifyReceipt(r) === 'proximo' && r.amountCentavos !== null)
    .sort((a, b) =>
      (a.periodStart ?? a.periodEnd ?? '').localeCompare(b.periodStart ?? b.periodEnd ?? ''),
    );
  const first = upcoming[0];
  if (first === undefined) return null;
  const amountLabel = formatCentavos(first.amountCentavos, first.currency);
  if (amountLabel === null) return null;
  return {
    amountLabel,
    dateLabel: formatShortDateMx(first.periodStart ?? first.periodEnd),
    isAutoDebit: first.channel === 'bank_debit',
  };
}

export const PAYMENT_CHANNELS = [
  ['bank_debit', 'Domiciliada'],
  ['agent_collection', 'Cobro manual'],
] as const;

/** Human-readable payment channel + frequency summary, e.g. "Domiciliada · Mensual". */
export function paymentSummaryLabel(
  channel: string | null | undefined,
  frequency: string | null | undefined,
): string | null {
  const parts: string[] = [];
  const channelLabel = PAYMENT_CHANNELS.find(([value]) => value === channel)?.[1];
  if (channelLabel !== undefined) parts.push(channelLabel);
  const freq = frequency?.trim() ?? '';
  if (freq !== '') {
    parts.push(freq.charAt(0).toUpperCase() + freq.slice(1).toLowerCase());
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}
