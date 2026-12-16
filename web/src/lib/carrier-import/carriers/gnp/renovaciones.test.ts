import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { parseCarrierFile } from '../../index.ts';
import { parseGnpRenovacionesXlsx } from './entry.ts';

/** Synthetic 14-digit Luhn-valid numbers (never real policies). */
const POLICY_OLD_1 = '40000000000002';
const POLICY_NEW_1 = '00380000000006';
const POLICY_OLD_2 = '10000000000009';
const POLICY_OLD_3 = '20000000000008';
const POLICY_OLD_4 = '30000000000007';

const RENEWAL_HEADERS = [
  'Contratante',
  'Descripción',
  'Distintivo bajo Kilometraje',
  'Fin de vigencia',
  'Estatus',
  'Motivo rechazo',
  'Inicio de vigencia',
  'No. póliza',
  'Versión póliza',
  'Forma de pago',
  'Conducto de pago',
  'Prima anterior',
  'Prima nueva',
  'Póliza renovada',
];

async function buildXlsxBytes(
  headers: readonly string[],
  rows: readonly (readonly (string | number | Date | null)[])[],
): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.created = new Date('2026-12-09T02:00:00.000Z');
  wb.modified = new Date('2026-12-16T18:00:00.000Z');
  const ws = wb.addWorksheet('Previos Renovacion');
  ws.addRow([...headers]);
  for (const row of rows) {
    ws.addRow([...row]);
  }
  const buffer = await wb.xlsx.writeBuffer();
  return new Uint8Array(buffer);
}

describe('parseGnpRenovacionesXlsx', () => {
  it('parses all 14 columns, trims 30-char padded Forma de pago, maps all 4 statuses, and treats 0 as null', async () => {
    const bytes = await buildXlsxBytes(RENEWAL_HEADERS, [
      [
        'CONTRATANTE SINTETICO UNO',
        'SEDAN COMPACTO TURBO',
        'NO',
        '2026-04-15',
        'RENOVADA',
        '',
        '2025-04-15',
        POLICY_OLD_1,
        '1',
        'MENSUAL'.padEnd(30, ' '),
        'Banco',
        12500.5,
        13450.75,
        POLICY_NEW_1,
      ],
      [
        'CONTRATANTE SINTETICO DOS',
        'SUV FAMILIAR AUTOMATICA',
        'SI',
        new Date(Date.UTC(2026, 3, 20)),
        'POR RENOVAR',
        '',
        new Date(Date.UTC(2025, 3, 20)),
        POLICY_OLD_2,
        '2',
        'ANUAL'.padEnd(30, ' '),
        'Intermediario',
        '9800.00',
        '10250.25',
        '0',
      ],
      [
        'CONTRATANTE SINTETICO TRES',
        'PICKUP DOBLE CABINA',
        'NO',
        '2026-04-25',
        'SIN RENOVACIÓN ÁGIL',
        '',
        '2025-04-25',
        POLICY_OLD_3,
        '1',
        'SEMESTRAL'.padEnd(30, ' '),
        'Intermediario',
        15000,
        16100,
        0,
      ],
      [
        'CONTRATANTE SINTETICO CUATRO',
        'HATCHBACK URBANO',
        'NO',
        '2026-04-30',
        'CANCELADA NO RENOVABLE',
        'SINIESTRALIDAD ALTA',
        '2025-04-30',
        POLICY_OLD_4,
        '1',
        'ANUAL'.padEnd(30, ' '),
        'Banco',
        8400.1,
        '',
        '0',
      ],
    ]);

    const result = await parseCarrierFile(bytes, { fileName: 'Lista_previos_renovacion.xlsx' });
    expect(result.carrier).toBe('gnp');
    expect(result.reportKind).toBe('renewals');
    expect(result.sourceAsOf).toBe('2026-12-08');
    expect(result.detectionMode).toBe('exact');
    expect(result.guardrails).toEqual([]);
    expect(result.rowErrors).toEqual([]);
    expect(result.renewals).toHaveLength(4);

    expect(result.renewals[0]).toMatchObject({
      policyNumber: POLICY_OLD_1,
      renewedPolicyNumber: POLICY_NEW_1,
      status: 'renovada',
      rawCarrierStatus: 'RENOVADA',
      paymentFrequency: 'MENSUAL',
      channel: 'bank_debit',
      previousPremiumCentavos: 1250050,
      newPremiumCentavos: 1345075,
      currency: 'MXN',
      coverageStartDate: '2025-04-15',
      coverageEndDate: '2026-04-15',
      isAdditionalContribution: false,
    });

    expect(result.renewals[1]).toMatchObject({
      status: 'por_renovar',
      renewedPolicyNumber: null,
      paymentFrequency: 'ANUAL',
      coverageStartDate: '2025-04-20',
      coverageEndDate: '2026-04-20',
    });

    expect(result.renewals[2]).toMatchObject({
      status: 'sin_renovacion_agil',
      renewedPolicyNumber: null,
      paymentFrequency: 'SEMESTRAL',
    });

    expect(result.renewals[3]).toMatchObject({
      status: 'cancelada_no_renovable',
      rejectionReason: 'SINIESTRALIDAD ALTA',
      newPremiumCentavos: null,
      previousPremiumCentavos: 840010,
    });
  });

  it('isolates row errors and flags scientific notation without leaking PII', async () => {
    const privateName = 'CONTRATANTE PRIVADO SINTETICO';
    const bytes = await buildXlsxBytes(RENEWAL_HEADERS, [
      [
        privateName,
        'SEDAN',
        'NO',
        '2026-05-01',
        'POR RENOVAR',
        '',
        '2025-05-01',
        '3.4821E+13',
        '1',
        'ANUAL',
        'Banco',
        10000,
        11000,
        '0',
      ],
      [
        'CONTRATANTE VALIDO',
        'SUV',
        'NO',
        '2026-05-10',
        'POR RENOVAR',
        '',
        '2025-05-10',
        POLICY_OLD_1,
        '1',
        'ANUAL',
        'Intermediario',
        10000,
        11000,
        '0',
      ],
    ]);

    const result = await parseGnpRenovacionesXlsx(bytes);
    expect(result.renewals).toHaveLength(1);
    expect(result.guardrails).toContain('scientific_notation_corrupted');
    expect(result.guardrails).toContain('partial_row_errors');
    expect(result.rowErrors).toEqual([
      { row: 2, column: 'policyNumber', code: 'scientific_notation_corrupted' },
    ]);

    const diag = JSON.stringify({ errors: result.rowErrors, guardrails: result.guardrails });
    expect(diag).not.toContain(privateName);
    expect(diag).not.toContain('3.4821E+13');
  });

  it('triggers Layer 2 fallback on renamed headers and returns invalid_xlsx on corrupt bytes', async () => {
    const renamedHeaders = RENEWAL_HEADERS.map((h) => {
      if (h === 'No. póliza') return 'Poliza';
      if (h === 'Contratante') return 'Cliente';
      return h;
    });
    const bytes = await buildXlsxBytes(renamedHeaders, [
      [
        'CONTRATANTE FALLBACK',
        'SEDAN',
        'NO',
        '2026-05-10',
        'POR RENOVAR',
        '',
        '2025-05-10',
        POLICY_OLD_1,
        '1',
        'ANUAL',
        'Banco',
        10000,
        11000,
        '0',
      ],
    ]);

    const fallback = await parseGnpRenovacionesXlsx(bytes);
    expect(fallback.detectionMode).toBe('fallback_needs_confirmation');
    expect(fallback.reportKind).toBe('renewals');
    expect(fallback.guardrails).toContain('header_fallback_used');
    expect(fallback.renewals).toEqual([]);

    const confirmedMapping = Object.fromEntries(
      fallback.proposedMapping.map((entry) => [entry.canonicalField, entry.matchedHeader]),
    );
    const confirmed = await parseGnpRenovacionesXlsx(bytes, {
      confirmedReportKind: 'renewals',
      confirmedMapping,
    });
    expect(confirmed.detectionMode).toBe('exact');
    expect(confirmed.renewals).toHaveLength(1);

    const corrupt = await parseGnpRenovacionesXlsx(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0xff]));
    expect(corrupt.fileError).toBe('invalid_xlsx');
    expect(corrupt.detectionMode).toBe('unrecognized');
  });
});
