import { describe, expect, it } from 'vitest';
import { computeHeaderSignature, detectCarrierReport } from './detector.ts';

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
