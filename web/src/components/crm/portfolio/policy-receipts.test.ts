import { describe, expect, it } from 'vitest';
import type { PolicyCarrierReceipt } from '@/lib/crm/portfolio-types';
import { buildReceiptHistory, nextUpcomingReceipt, paymentSummaryLabel } from './policy-receipts';

function receipt(overrides: Partial<PolicyCarrierReceipt> = {}): PolicyCarrierReceipt {
  return {
    externalFolio: '0000275160',
    reportKind: 'pending_receipts',
    carrierStatus: 'pendiente',
    amountCentavos: 143353,
    currency: 'MXN',
    periodStart: '2027-01-20',
    periodEnd: '2027-02-20',
    paidOn: null,
    cancelledOn: null,
    channel: 'bank_debit',
    ...overrides,
  };
}

describe('buildReceiptHistory', () => {
  it('orders rejected and exigible before upcoming, paid, and cancelled', () => {
    const rows = buildReceiptHistory([
      receipt({
        externalFolio: '0000100001',
        reportKind: 'paid_receipts',
        carrierStatus: 'pagado',
        paidOn: '2026-10-20',
      }),
      receipt({
        externalFolio: '0000100004',
        reportKind: 'pending_receipts',
        carrierStatus: 'pendiente',
        periodStart: '2027-02-20',
      }),
      receipt({
        externalFolio: '0000100003',
        reportKind: 'pending_receipts',
        carrierStatus: 'rechazado',
        periodStart: '2026-12-20',
      }),
      receipt({
        externalFolio: '0000100002',
        reportKind: 'paid_receipts',
        carrierStatus: 'pagado',
        paidOn: '2026-11-20',
      }),
    ]);
    expect(rows.map((r) => [r.kind, r.folioLabel])).toEqual([
      ['rechazado', 'Recibo 0000100003'],
      ['proximo', 'Recibo 0000100004'],
      ['pagado', 'Recibo 0000100002'],
      ['pagado', 'Recibo 0000100001'],
    ]);
    expect(rows[0]?.amountLabel).toBe('$1,433.53');
  });
});

describe('nextUpcomingReceipt', () => {
  it('picks the earliest upcoming receipt with amount and auto-debit flag', () => {
    const next = nextUpcomingReceipt([
      receipt({ externalFolio: '2', periodStart: '2027-02-20', amountCentavos: 200000 }),
      receipt({ externalFolio: '1', periodStart: '2027-01-20', amountCentavos: 143353 }),
      receipt({
        externalFolio: '0',
        reportKind: 'paid_receipts',
        carrierStatus: 'pagado',
        paidOn: '2026-12-20',
      }),
    ]);
    expect(next).toMatchObject({
      amountLabel: '$1,433.53',
      isAutoDebit: true,
    });
    expect(next?.dateLabel).toContain('2027');
  });

  it('returns null when no upcoming receipts exist', () => {
    expect(
      nextUpcomingReceipt([
        receipt({ reportKind: 'paid_receipts', carrierStatus: 'pagado', paidOn: '2026-12-20' }),
      ]),
    ).toBeNull();
  });
});

describe('paymentSummaryLabel', () => {
  it('formats channel and frequency cleanly', () => {
    expect(paymentSummaryLabel('bank_debit', 'MENSUAL')).toBe('Domiciliada · Mensual');
    expect(paymentSummaryLabel('agent_collection', 'ANUAL')).toBe('Cobro manual · Anual');
    expect(paymentSummaryLabel(null, 'CONTADO')).toBe('Contado');
    expect(paymentSummaryLabel(null, null)).toBeNull();
  });
});
