// Quálitas renewal reports and detection, from the synthetic `.xls` fixtures.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseCarrierFile } from '../../parse.ts';
import { UPCOMING_RECORDS } from './fixtures/data.ts';
import { upcomingSheet } from './fixtures/layouts.ts';
import { buildSheet } from './fixtures/sheets.ts';

const NAMES = [
  'por-cobrar', 'pagadas', 'canceladas', 'por-vencer', 'renovadas', 'no-renovadas',
] as const;

const fixture = (name: string): Uint8Array =>
  new Uint8Array(readFileSync(new URL(`./fixtures/${name}.xls`, import.meta.url)));

describe('Pólizas por vencer', () => {
  it('joins the two rows of each record and splits the 18-digit key', async () => {
    const result = await parseCarrierFile(fixture('por-vencer'));
    expect(result).toMatchObject({ reportKind: 'renewals', sourceReport: 'qualitas_por_vencer' });
    expect(result.guardrails).toEqual([]);
    expect(result.renewals).toHaveLength(2);
    expect(result.renewals[0]).toMatchObject({
      policyNumber: '1000000001',
      policyholderName: 'JUAN PEREZ LOPEZ',
      status: 'por_renovar',
      coverageStartDate: null,
      coverageEndDate: '2026-12-20',
      vehicleDescription: 'NISSAN VERSA SENSE',
      paymentFrequency: 'MENSUAL',
      channel: 'unknown',
      extra: {
        endorsement: '000000',
        client_code: '0000000001',
        model_year: '2021',
        coverage: 'AMPLIA',
      },
    });
    expect(result.renewals[1]?.extra['coverage']).toBe('PREMIUM');
    expect(result.renewals[1]?.policyholderName).toBe('MARÍA GARCIA RUIZ');
  });

  it('rejects a key that is not 18 digits without losing the other record', async () => {
    const [first, second] = UPCOMING_RECORDS;
    const broken = { a: (first?.a ?? []).map((c, i) => (i === 1 ? '1000000001' : c)), b: first?.b ?? [] };
    const result = await parseCarrierFile(upcomingSheet([broken, second ?? broken]));
    expect(result.renewals).toHaveLength(1);
    expect(result.rowErrors).toEqual([{ row: 18, column: 'policyKey', code: 'invalid_id' }]);
  });
});

describe('Pólizas renovadas', () => {
  it('links the old policy to the new one and reads PAGO words', async () => {
    const result = await parseCarrierFile(fixture('renovadas'));
    expect(result).toMatchObject({ reportKind: 'renewals', sourceReport: 'qualitas_renovadas' });
    expect(result.renewals[0]).toMatchObject({
      policyNumber: '1000000001',
      renewedPolicyNumber: '2000000001',
      status: 'renovada',
      coverageEndDate: '2026-10-15',
      paymentFrequency: 'CONTADO',
      extra: { plan: 'AMPLIA' },
    });
    expect(result.renewals[1]?.paymentFrequency).toBe('MENSUAL');
  });
});

describe('Pólizas no renovadas', () => {
  it('reuses cancelada_no_renovable and keeps reason, competitor and VIN', async () => {
    const result = await parseCarrierFile(fixture('no-renovadas'));
    expect(result).toMatchObject({ reportKind: 'renewals', sourceReport: 'qualitas_no_renovadas' });
    expect(result.renewals[0]).toMatchObject({
      policyNumber: '1000000001',
      status: 'cancelada_no_renovable',
      rejectionReason: 'PRECIO',
      extra: { endorsement: '000000', vin: 'VIN00000000000001', competitor: 'OTRA ASEGURADORA' },
    });
    expect(result.renewals[1]?.rejectionReason).toBeNull();
    expect(result.renewals[1]?.extra).toEqual({ endorsement: '000000' });
  });
});

describe('detection', () => {
  const expected: Record<(typeof NAMES)[number], string> = {
    'por-cobrar': 'qualitas_por_cobrar',
    pagadas: 'qualitas_pagadas',
    canceladas: 'qualitas_canceladas',
    'por-vencer': 'qualitas_por_vencer',
    renovadas: 'qualitas_renovadas',
    'no-renovadas': 'qualitas_no_renovadas',
  };

  it.each(NAMES)('%s is recognized as exactly its own report', async (name) => {
    const result = await parseCarrierFile(fixture(name));
    expect(result.detectionMode).toBe('exact');
    expect(result.carrier).toBe('qualitas');
    expect(result.sourceReport).toBe(expected[name]);
  });

  it('leaves an unknown .xls unrecognized', async () => {
    const other = buildSheet([{ 1: 'FOO', 3: 'BAR', 5: 'BAZ' }, null], [{ 1: 'a', 3: 'b', 5: 'c' }]);
    const result = await parseCarrierFile(other);
    expect(result).toMatchObject({ carrier: null, detectionMode: 'unrecognized' });
    expect(result.fileError).toBeUndefined();
  });

  it('leaves a Quálitas-style report that is not supported yet unrecognized', async () => {
    const emitidas = buildSheet(
      [{ 1: 'Moneda', 3: 'Nombre Asegurado', 7: 'Ramo', 9: 'Póliza', 11: 'Endoso' }, null],
      [{ 1: '00', 3: 'JUAN PEREZ', 7: '04', 9: '1000000001', 11: '000000' }],
    );
    const result = await parseCarrierFile(emitidas);
    expect(result.detectionMode).toBe('unrecognized');
  });

  it('reports corrupt .xls bytes as unreadable', async () => {
    const bytes = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 1, 2, 3]);
    expect((await parseCarrierFile(bytes)).fileError).toBe('xls_unreadable');
  });
});
