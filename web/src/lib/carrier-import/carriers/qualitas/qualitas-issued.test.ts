// Quálitas Pólizas emitidas parsed from the synthetic `.xls` fixture.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseCarrierFile } from '../../parse.ts';
import { ISSUED_ROWS } from './fixtures/data.ts';
import { issuedSheet } from './fixtures/layouts.ts';

const fixture = new Uint8Array(readFileSync(new URL('./fixtures/emitidas.xls', import.meta.url)));

describe('Pólizas emitidas', () => {
  it('is detected by its headers and keeps every row, endorsements included', async () => {
    const result = await parseCarrierFile(fixture);
    expect(result).toMatchObject({
      carrier: 'qualitas',
      reportKind: 'issued_policies',
      sourceReport: 'qualitas_emitidas',
      insurerLabel: 'Quálitas',
      detectionMode: 'exact',
      guardrails: [],
      sourceAsOf: '2026-12-10',
    });
    expect(result.stats).toMatchObject({ totalDataRows: 4, parsedRows: 4, skippedRows: 0 });
    expect(result.issuedPolicies).toHaveLength(4);
    expect(result.receipts).toHaveLength(0);
  });

  it('reads the base policy fields and keeps leading zeros', async () => {
    const { issuedPolicies } = await parseCarrierFile(fixture);
    expect(issuedPolicies[0]).toMatchObject({
      policyNumber: '1000000001',
      endorsement: '000000',
      clientName: 'JUAN PEREZ LOPEZ',
      lineOfBusiness: 'autos',
      issuedOn: '2026-12-01',
      startOn: '2026-12-01',
      totalPremiumCentavos: 1245371,
      currency: 'MXN',
      extra: { tipo_operacion: 'Poliza', usuario: 'MAESTRA' },
    });
    expect(issuedPolicies[1]?.startOn).toBe('2026-12-06');
    expect(issuedPolicies[1]?.clientName).toBe('MARÍA GARCIA RUIZ');
  });

  it('reads endorsement rows as rows of their own, with zero premium', async () => {
    const { issuedPolicies } = await parseCarrierFile(fixture);
    expect(issuedPolicies[2]).toMatchObject({
      policyNumber: '1000000001',
      endorsement: '000007',
      totalPremiumCentavos: 0,
      extra: { tipo_operacion: 'Sin Prima' },
    });
  });

  it('reports rows with a bad policy number without dropping the rest', async () => {
    const bad = [['00', 'X Y', '04', '12', '000000', '2026-12-01', '2026-12-01', '1.00', 'Poliza', 'M'], ...ISSUED_ROWS];
    const result = await parseCarrierFile(issuedSheet(bad));
    expect(result.issuedPolicies).toHaveLength(4);
    expect(result.rowErrors).toHaveLength(1);
    expect(result.guardrails).toContain('partial_row_errors');
  });
});
