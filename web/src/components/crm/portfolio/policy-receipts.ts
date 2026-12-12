// Pure helpers for displaying carrier-reported receipts and payment labels in the Pólizas tab.
import type { PolicyCarrierReceipt } from '@/lib/crm/portfolio-types';

export type ReceiptDisplayKind = 'rechazado' | 'exigible' | 'proximo' | 'pagado' | 'cancelado';

export interface ReceiptDisplayRow {
  readonly key: string;
  readonly kind: ReceiptDisplayKind;
  readonly badge: string;
  readonly folioLabel: string;
  readonly dateLabel: string | null;
  readonly amountLabel: string | null;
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
  if (r.reportKind === 'paid_receipts' || r.carrierStatus === 'pagado') return 'pagado';
  if (r.reportKind === 'cancelled_receipts' || r.carrierStatus === 'cancelado') return 'cancelado';
  if (r.carrierStatus === 'rechazado') return 'rechazado';
  if (r.carrierStatus === 'pendiente_exigible') return 'exigible';
  return 'proximo';
}

const KIND_ORDER: Record<ReceiptDisplayKind, number> = {
  rechazado: 0,
  exigible: 1,
  proximo: 2,
  pagado: 3,
  cancelado: 4,
};

const KIND_BADGE: Record<ReceiptDisplayKind, string> = {
  rechazado: 'Rechazado',
  exigible: 'Pendiente exigible',
  proximo: 'Próximo',
  pagado: 'Pagado',
  cancelado: 'Cancelado',
};

function receiptDateLabel(r: PolicyCarrierReceipt, kind: ReceiptDisplayKind): string | null {
  if (kind === 'pagado' && r.paidOn !== null) {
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
    const folio = r.externalFolio;
    const folioLabel = folio.length > 6 ? `Recibo …${folio.slice(-6)}` : `Recibo ${folio}`;
    return {
      key: `${r.reportKind}:${r.externalFolio}`,
      kind,
      badge: KIND_BADGE[kind],
      folioLabel,
      dateLabel: receiptDateLabel(r, kind),
      amountLabel: formatCentavos(r.amountCentavos, r.currency),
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

/** Human-readable payment channel + frequency summary, e.g. "Domiciliada · Mensual". */
export function paymentSummaryLabel(
  channel: string | null | undefined,
  frequency: string | null | undefined,
): string | null {
  const parts: string[] = [];
  if (channel === 'bank_debit') parts.push('Domiciliada');
  else if (channel === 'agent_collection') parts.push('Cobro manual');
  const freq = frequency?.trim() ?? '';
  if (freq !== '') {
    parts.push(freq.charAt(0).toUpperCase() + freq.slice(1).toLowerCase());
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}
