// Deduplicates paid receipt observations for Finanzas so repeated or adjusted historical exports
// never double-count a commission. Pure: zero I/O.
import { insurerKey, policyKey, type PaidReceipt } from './collected';

export interface PaidReceiptObservationRow {
  readonly id?: string | undefined;
  readonly carrier: string;
  readonly policy_number: string;
  readonly external_folio: string;
  readonly period_start: string | null;
  readonly paid_on: string | null;
  readonly observed_at?: string | undefined;
  readonly extra?: unknown;
}

export interface PaidReceiptDateConflict {
  readonly carrier: string;
  readonly policyNumber: string;
  readonly externalFolio: string;
  readonly previousPaidOn: string;
  readonly latestPaidOn: string;
}

export interface DeduplicatedPaidReceipts {
  readonly receipts: readonly PaidReceipt[];
  readonly conflicts: readonly PaidReceiptDateConflict[];
}

function readEndorsement(extra: unknown): string {
  if (typeof extra !== 'object' || extra === null || !('endorsement' in extra)) return '';
  return typeof extra.endorsement === 'string' ? extra.endorsement.trim() : '';
}

function dedupeKey(row: PaidReceiptObservationRow): string {
  const carrier = insurerKey(row.carrier);
  const folio = row.external_folio.trim();
  // Quálitas stores paid_on in period_start; key by folio + endorsement so a corrected payment date
  // updates the existing entry instead of summing a second commission.
  if (carrier === 'qualitas' && folio !== '') {
    return `${carrier}|${folio}|${readEndorsement(row.extra)}`;
  }
  return `${policyKey(row.carrier, row.policy_number)}|${folio}|${row.period_start ?? ''}`;
}

function compareObservationOrder(a: PaidReceiptObservationRow, b: PaidReceiptObservationRow): number {
  const byTime = (a.observed_at ?? '').localeCompare(b.observed_at ?? '');
  if (byTime !== 0) return byTime;
  return (a.id ?? '').localeCompare(b.id ?? '');
}

/**
 * Collapses append-only paid receipt rows into one entry per real receipt.
 * Later observations win; when the same receipt reports a different `paid_on`, keeps one entry
 * and flags the date conflict for review instead of counting two commissions.
 */
export function deduplicatePaidReceipts(
  rows: readonly PaidReceiptObservationRow[],
): DeduplicatedPaidReceipts {
  const ordered = [...rows].sort(compareObservationOrder);
  const seen = new Map<string, PaidReceipt>();
  const conflicts: PaidReceiptDateConflict[] = [];

  for (const r of ordered) {
    if (r.paid_on === null) continue;
    const key = dedupeKey(r);
    const prev = seen.get(key);
    if (prev !== undefined && prev.paidOn !== r.paid_on) {
      conflicts.push({
        carrier: r.carrier,
        policyNumber: r.policy_number,
        externalFolio: r.external_folio,
        previousPaidOn: prev.paidOn,
        latestPaidOn: r.paid_on,
      });
    }
    seen.set(key, {
      carrier: r.carrier,
      policyNumber: r.policy_number,
      periodStart: r.period_start,
      paidOn: r.paid_on,
    });
  }

  return { receipts: [...seen.values()], conflicts };
}
