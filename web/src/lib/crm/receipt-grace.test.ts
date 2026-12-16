import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GRACE_PERIOD_DAYS,
  evaluateReceiptGrace,
  formatCollectionGraceTag,
  formatReceiptGraceInfo,
  formatRejectionGraceTag,
  isGraceExpiredReasonLabel,
  isGraceReasonLabel,
  readGraceEnd,
} from './receipt-grace';

describe('receipt grace period (GNP 30d default vs Quálitas explicit VENCIMIENTO)', () => {
  it('reads a valid YYYY-MM-DD grace_end from carrier_receipt_observations.extra', () => {
    expect(readGraceEnd({ grace_end: '2026-12-19', serie: '01/04' })).toBe('2026-12-19');
    expect(readGraceEnd({ grace_end: 'invalid' })).toBeNull();
    expect(readGraceEnd(null)).toBeNull();
    expect(readGraceEnd({})).toBeNull();
  });

  it('uses 30 calendar days by default when carrier omits grace_end (GNP)', () => {
    expect(DEFAULT_GRACE_PERIOD_DAYS).toBe(30);
    // Due Dec 1, today Dec 16 -> 15d overdue, 15d left before cancellation (Dec 31).
    const inGrace = evaluateReceiptGrace({ period_start: '2026-12-01' }, '2026-12-16');
    expect(inGrace).toMatchObject({
      phase: 'in_grace',
      daysUntilDue: -15,
      daysOverdue: 15,
      graceEnd: '2026-12-31',
      daysLeftInGrace: 15,
      daysPastGrace: null,
      hasZeroGrace: false,
    });
    expect(formatCollectionGraceTag(inGrace)).toBe('Vencido · cancela en 15d');
    expect(formatRejectionGraceTag(inGrace)).toBe('Cobro Rechazado · cancela en 15d');

    // Exact last day of 30-day window (Dec 31): cancels today at 12:00 if unpaid.
    const lastDay = evaluateReceiptGrace({ period_start: '2026-12-01' }, '2026-12-31');
    expect(lastDay.phase).toBe('in_grace');
    expect(lastDay.daysLeftInGrace).toBe(0);
    expect(formatCollectionGraceTag(lastDay)).toBe('Vencido · cancela hoy');
    expect(formatRejectionGraceTag(lastDay)).toBe('Cobro Rechazado · cancela hoy');

    // Day 31 (Jan 1): past grace -> sin cobertura.
    const expired = evaluateReceiptGrace({ period_start: '2026-12-01' }, '2027-01-01');
    expect(expired).toMatchObject({
      phase: 'grace_expired',
      daysUntilDue: -31,
      daysOverdue: 31,
      graceEnd: '2026-12-31',
      daysLeftInGrace: null,
      daysPastGrace: 1,
      hasZeroGrace: false,
    });
    expect(formatCollectionGraceTag(expired)).toBe('Sin cobertura · 31d');
    expect(formatRejectionGraceTag(expired)).toBe('Cobro Rechazado · sin cobertura');
  });

  it('honors Quálitas 14-day grace_end on first/annual receipts', () => {
    const q = { period_start: '2026-12-05', grace_end: '2026-12-19' };
    const inGrace = evaluateReceiptGrace(q, '2026-12-16');
    expect(inGrace.phase).toBe('in_grace');
    expect(inGrace.daysLeftInGrace).toBe(3);
    expect(formatCollectionGraceTag(inGrace)).toBe('Vencido · cancela en 3d');

    const expired = evaluateReceiptGrace(q, '2026-12-20');
    expect(expired.phase).toBe('grace_expired');
    expect(expired.daysOverdue).toBe(15);
    expect(expired.daysPastGrace).toBe(1);
    expect(formatCollectionGraceTag(expired)).toBe('Sin cobertura · 15d');
  });

  it('treats Quálitas subsequent receipts (0 grace days, grace_end === period_start) as lapsed right after due date', () => {
    const subsequent = { period_start: '2026-12-10', grace_end: '2026-12-10' };
    const onDue = evaluateReceiptGrace(subsequent, '2026-12-10');
    expect(onDue.phase).toBe('upcoming');
    expect(formatCollectionGraceTag(onDue)).toBe('Vence hoy');

    const nextDay = evaluateReceiptGrace(subsequent, '2026-12-11');
    expect(nextDay.phase).toBe('grace_expired');
    expect(nextDay.hasZeroGrace).toBe(true);
    expect(formatCollectionGraceTag(nextDay)).toBe('Sin cobertura · 1d');
    expect(
      formatReceiptGraceInfo({
        kind: 'cobranza',
        graceState: 'grace_expired',
        daysUntil: nextDay.daysUntilDue,
        graceDaysLeft: null,
        graceEnd: nextDay.graceEnd,
        hasZeroGrace: true,
      }),
    ).toContain('no tiene plazo adicional');
  });

  it('recognizes grace and expired labels consistently', () => {
    expect(isGraceReasonLabel('Vencido · cancela en 12d')).toBe(true);
    expect(isGraceReasonLabel('Vencido · cancela hoy')).toBe(true);
    expect(isGraceReasonLabel('Cobro Rechazado · cancela en 12d')).toBe(true);
    expect(isGraceReasonLabel('Cobro Rechazado · cancela hoy')).toBe(true);
    expect(isGraceReasonLabel('Sin cobertura · 35d')).toBe(false);

    expect(isGraceExpiredReasonLabel('Sin cobertura · 35d')).toBe(true);
    expect(isGraceExpiredReasonLabel('Cobro Rechazado · sin cobertura')).toBe(true);
    expect(isGraceExpiredReasonLabel('Vencido · cancela en 12d')).toBe(false);
  });
});
