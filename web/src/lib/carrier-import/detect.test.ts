import { describe, expect, it } from 'vitest';
import { computeHeaderSignature, detectCarrierReport } from './detect.ts';

const PENDING_HEADERS = [
  'No. de Póliza',
  'Ramo',
  'Nombre de cliente',
  'No. de recibo/ Folio',
  'Estatus del recibo',
  'Monto',
  'Periodo desde',
  'Periodo hasta',
  'Conducto',
  'Tipo de recibo',
];

const PAID_HEADERS = [
  'No. de Póliza',
  'Ramo',
  'Nombre de cliente',
  'No. de recibo/ Folio',
  'Fecha de pago',
  'Monto',
  'Periodo desde',
  'Periodo hasta',
  'Conducto',
  'Tipo de recibo',
];

const CANCELLED_HEADERS = [
  'No. de Póliza',
  'Ramo',
  'Nombre de cliente',
  'No. de recibo/ Folio',
  'Fecha de cancelación',
  'Monto',
  'Periodo desde',
  'Periodo hasta',
  'Conducto',
];

describe('detectCarrierReport', () => {
  it('detects all three GNP Cobranza reports in Layer 1 exact mode', () => {
    const pending = detectCarrierReport({
      headers: PENDING_HEADERS,
      sampleRows: [],
      fileKind: 'csv',
    });
    expect(pending.carrier).toBe('gnp');
    expect(pending.reportKind).toBe('pending_receipts');
    expect(pending.detectionMode).toBe('exact');
    expect(pending.proposedMapping).toHaveLength(10);
    expect(pending.headerSignature).toBe(computeHeaderSignature(PENDING_HEADERS));

    const paid = detectCarrierReport({ headers: PAID_HEADERS, sampleRows: [], fileKind: 'csv' });
    expect(paid.reportKind).toBe('paid_receipts');
    expect(paid.detectionMode).toBe('exact');

    const cancelled = detectCarrierReport({
      headers: CANCELLED_HEADERS,
      sampleRows: [],
      fileKind: 'csv',
    });
    expect(cancelled.reportKind).toBe('cancelled_receipts');
    expect(cancelled.detectionMode).toBe('exact');
  });

  it('proposes alias and pattern mappings in Layer 2 fallback_needs_confirmation mode', () => {
    const renamedHeaders = [
      'Columna X', // matched by 14-digit policy pattern
      'Ramo',
      'Cliente', // alias
      'Columna Y', // matched by 12-digit folio pattern
      'Estatus', // alias
      'Columna Z', // matched by money pattern
      'Periodo desde',
      'Periodo hasta',
      'Conducto',
      'Tipo de recibo',
    ];
    const sampleRows = [
      [
        '40000000000002',
        'Autos',
        'CLIENTE DEMO UNO',
        '001000000001',
        'Pendiente exigible',
        '$2,500.00 MXN',
        '01 - 03 - 2026',
        '01 - 04 - 2026',
        'Intermediario',
        'Subsecuente',
      ],
    ];

    const detected = detectCarrierReport({
      headers: renamedHeaders,
      sampleRows,
      fileKind: 'csv',
    });
    expect(detected.carrier).toBe('gnp');
    expect(detected.reportKind).toBe('pending_receipts');
    expect(detected.detectionMode).toBe('fallback_needs_confirmation');

    const byField = new Map(detected.proposedMapping.map((m) => [m.canonicalField, m]));
    expect(byField.get('policyNumber')).toEqual({
      canonicalField: 'policyNumber',
      matchedHeader: 'Columna X',
      confidence: 'pattern',
    });
    expect(byField.get('folio')).toEqual({
      canonicalField: 'folio',
      matchedHeader: 'Columna Y',
      confidence: 'pattern',
    });
    expect(byField.get('amount')).toEqual({
      canonicalField: 'amount',
      matchedHeader: 'Columna Z',
      confidence: 'pattern',
    });
    expect(byField.get('clientName')?.confidence).toBe('alias');
  });

  it('returns unrecognized for unrelated headers', () => {
    const result = detectCarrierReport({
      headers: ['ID', 'Title', 'Notes'],
      sampleRows: [['1', 'Hello', 'World']],
      fileKind: 'csv',
    });
    expect(result.detectionMode).toBe('unrecognized');
    expect(result.carrier).toBeNull();
    expect(result.reportKind).toBeNull();
    expect(result.proposedMapping).toEqual([]);
  });
});

describe('registry-driven detection', () => {
  it('identifies each GNP fixture as its own report (kind + sourceReport)', () => {
    const cases = [
      [PENDING_HEADERS, 'pending_receipts', 'gnp_pendientes'],
      [PAID_HEADERS, 'paid_receipts', 'gnp_pagadas'],
      [CANCELLED_HEADERS, 'cancelled_receipts', 'gnp_canceladas'],
    ] as const;
    for (const [headers, kind, source] of cases) {
      const result = detectCarrierReport({ headers, sampleRows: [] });
      expect(result).toMatchObject({ carrier: 'gnp', reportKind: kind, sourceReport: source });
    }
  });

  it('does not offer csv-only reports for an xlsx file and vice versa', () => {
    const asXlsx = detectCarrierReport({
      headers: PENDING_HEADERS,
      sampleRows: [],
      fileKind: 'xlsx',
    });
    expect(asXlsx.detectionMode).toBe('unrecognized');
  });

  it('returns unrecognized with no carriers and ignores carriers it was not given', () => {
    const result = detectCarrierReport({ headers: PENDING_HEADERS, sampleRows: [], carriers: [] });
    expect(result).toMatchObject({ carrier: null, reportKind: null, sourceReport: null });
  });

  it('detects reports of any carrier handed to it, with no carrier-specific code', () => {
    const fake = {
      id: 'acme',
      label: 'Acme',
      aliases: ['ACME'],
      reportsChannel: false,
      reports: [
        {
          kind: 'policy_cancellations',
          sourceReport: 'acme_bajas',
          title: 'Bajas',
          screen: 'Reportes › Bajas',
          recommended: true,
          files: ['xls'],
          fields: [
            { canonicalField: 'policyNumber', exactHeader: 'POLIZA', aliases: [], critical: true },
            { canonicalField: 'cause', exactHeader: 'CAUSA', aliases: [], critical: true },
          ],
          parse: () => {
            throw new Error('not used');
          },
        },
      ],
    } as const;
    const result = detectCarrierReport({
      headers: ['Póliza', 'Causa'],
      sampleRows: [],
      fileKind: 'xls',
      carriers: [fake],
    });
    expect(result).toMatchObject({
      carrier: 'acme',
      reportKind: 'policy_cancellations',
      sourceReport: 'acme_bajas',
      detectionMode: 'exact',
    });
  });
});
