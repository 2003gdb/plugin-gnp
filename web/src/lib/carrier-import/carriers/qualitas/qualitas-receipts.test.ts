// Quálitas receipt and cancellation reports parsed from the synthetic `.xls` fixtures.
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseCarrierFile } from '../../parse.ts';
import { PAID_ROWS, PENDING_ROWS } from './fixtures/data.ts';
import { paidSheet, pendingSheet } from './fixtures/layouts.ts';

const fixture = (name: string): Uint8Array =>
  new Uint8Array(readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-10T18:00:00Z'));
});
afterEach(() => vi.useRealTimers());

describe('Pólizas por cobrar', () => {
  it('reads rows by data column and stops at the footer', async () => {
    const result = await parseCarrierFile(fixture('por-cobrar.xls'));
    expect(result).toMatchObject({
      carrier: 'qualitas',
      reportKind: 'pending_receipts',
      sourceReport: 'qualitas_por_cobrar',
      insurerLabel: 'Quálitas',
      detectionMode: 'exact',
      guardrails: [],
    });
    expect(result.stats).toMatchObject({ totalDataRows: 4, parsedRows: 4, skippedRows: 0 });
    expect(result.receipts[0]).toMatchObject({
      policyNumber: '1000000001',
      folio: '0300000001',
      amountCentavos: 290264,
      currency: 'MXN',
      periodStart: '2026-12-05',
      channel: 'unknown',
      lineOfBusiness: 'autos',
      status: 'pending',
      extra: {
        serie: '01/04',
        endorsement: '000000',
        grace_end: '2026-12-19',
        client_code: '0000000001',
        payment_frequency: 'TRIMESTRAL',
      },
    });
  });

  it('marks receipts past their due date as exigible and never as rejected', async () => {
    const { receipts } = await parseCarrierFile(fixture('por-cobrar.xls'));
    expect(receipts.map((r) => r.rawCarrierStatus)).toEqual([
      'PENDIENTE EXIGIBLE',
      'PENDIENTE',
      'PENDIENTE',
      'PENDIENTE',
    ]);
  });

  it('exposes the footer generation date as the file as-of day', async () => {
    const result = await parseCarrierFile(fixture('por-cobrar.xls'));
    expect(result.sourceAsOf).toBe('2026-12-10');
  });

  it('judges overdue by the file as-of day, not the upload day (old file, clock at 2026-12-10)', async () => {
    const old = await parseCarrierFile(pendingSheet(PENDING_ROWS, '01/12/2026'));
    expect(old.sourceAsOf).toBe('2026-12-01');
    expect(old.receipts.map((r) => r.rawCarrierStatus)).toEqual([
      'PENDIENTE',
      'PENDIENTE',
      'PENDIENTE',
      'PENDIENTE',
    ]);
    const fresh = await parseCarrierFile(pendingSheet(PENDING_ROWS, '10/12/2026'));
    expect(fresh.receipts[0]?.rawCarrierStatus).toBe('PENDIENTE EXIGIBLE');
  });

  it('rebuilds the lost letter in names and splits nothing from the 10-digit policy', async () => {
    const { receipts } = await parseCarrierFile(fixture('por-cobrar.xls'));
    expect(receipts[1]?.clientName).toBe('MARÍA GARCIA RUIZ');
    expect(receipts[2]?.policyNumber).toBe('1000000002');
  });
});

describe('Pólizas pagadas', () => {
  it('drops the exact duplicate row without a duplicate-folio guardrail', async () => {
    const result = await parseCarrierFile(fixture('pagadas.xls'));
    expect(result).toMatchObject({ reportKind: 'paid_receipts', sourceReport: 'qualitas_pagadas' });
    expect(result.stats).toMatchObject({ totalDataRows: 4, parsedRows: 3, skippedRows: 1 });
    expect(result.guardrails).toEqual([]);
    expect(result.receipts[0]).toMatchObject({
      folio: '0400000001',
      paymentDate: '2026-11-03',
      amountCentavos: 290000,
      status: 'paid',
      rawCarrierStatus: null,
      extra: { serie: '01/04', endorsement: '000000' },
    });
  });

  it('still blocks a repeated receipt whose rows differ', async () => {
    const first = PAID_ROWS[0] ?? [];
    const changed = first.map((cell, i) => (i === 8 ? '3,000.00' : cell));
    const result = await parseCarrierFile(paidSheet([first, changed]));
    expect(result.guardrails).toContain('duplicate_folio_in_file');
    expect(result.stats.duplicateFolioCount).toBe(1);
    expect(result.receipts).toHaveLength(1);
  });

  it('reports a bad policy number by row and column without cell text', async () => {
    const first = PAID_ROWS[0] ?? [];
    const result = await parseCarrierFile(paidSheet([first.map((c, i) => (i === 1 ? '12345' : c))]));
    expect(result.rowErrors).toEqual([{ row: 17, column: 'policyNumber', code: 'invalid_id' }]);
    expect(result.guardrails).toContain('partial_row_errors');
  });
});

describe('Pólizas canceladas', () => {
  it('reads the cancellation date, cause, negative premiums and frequency', async () => {
    const result = await parseCarrierFile(fixture('canceladas.xls'));
    expect(result).toMatchObject({
      reportKind: 'policy_cancellations',
      sourceReport: 'qualitas_canceladas',
      guardrails: [],
    });
    expect(result.policyCancellations).toHaveLength(3);
    expect(result.policyCancellations[0]).toMatchObject({
      policyNumber: '1000000001',
      cancelledOn: '2026-11-04',
      causeCode: 'CANC.AFP',
      causeText: 'CANCELACION AUTOMATICA POR FALTA DE PAGO.',
      premiumCentavos: -116000,
      paymentFrequency: 'MENSUAL',
      extra: { endorsement: '000010' },
    });
    expect(result.policyCancellations[1]).toMatchObject({
      clientName: 'MARÍA GARCIA RUIZ',
      premiumCentavos: -1159999,
      paymentFrequency: 'CONTADO',
    });
  });
});
