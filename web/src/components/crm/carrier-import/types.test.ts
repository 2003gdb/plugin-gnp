import { describe, expect, it } from 'vitest';
import {
  applyOrder,
  buildConfirmedMappingsPayload,
  fieldLabel,
  missingReportNotices,
  uploadResponseSchema,
  type FileInspection,
} from './types';

const inspection: FileInspection = {
  fileName: 'x.xls',
  carrier: null,
  carrierLabel: null,
  sourceReport: null,
  reportTitle: null,
  recommended: [],
  reportKind: 'pending_receipts',
  detectionMode: 'exact',
  guardrails: [],
  proposedMapping: [],
  stats: { totalDataRows: 1, parsedRows: 1, skippedRows: 0, errorCount: 0, duplicateFolioCount: 0 },
  rowErrorCount: 0,
  guidance: [],
};

describe('Momento 1 upload modal response schemas and mapping payload', () => {
  it('builds confirmedMappings payload keyed by fileName with optional reportKind', () => {
    const files: FileInspection[] = [
      {
        fileName: 'pendientes.csv',
        carrier: 'gnp',
        carrierLabel: 'GNP',
        sourceReport: 'gnp_pendientes',
        reportTitle: 'Pólizas pendientes',
        recommended: [],
        reportKind: 'pending_receipts',
        detectionMode: 'fallback_needs_confirmation',
        guardrails: ['header_fallback_used'],
        proposedMapping: [
          { canonicalField: 'policyNumber', matchedHeader: 'NUM POLIZA', confidence: 'alias' },
          { canonicalField: 'amount', matchedHeader: 'IMPORTE', confidence: 'alias' },
        ],
        stats: {
          totalDataRows: 12,
          parsedRows: 12,
          skippedRows: 0,
          errorCount: 0,
          duplicateFolioCount: 0,
        },
        rowErrorCount: 0,
        guidance: ['Algunas columnas cambiaron de nombre.'],
      },
    ];
    expect(buildConfirmedMappingsPayload(files)).toEqual({
      'pendientes.csv': {
        reportKind: 'pending_receipts',
        mapping: {
          policyNumber: 'NUM POLIZA',
          amount: 'IMPORTE',
        },
      },
    });
    expect(fieldLabel('policyNumber')).toBe('Póliza');
    expect(fieldLabel('unknownField')).toBe('unknownField');
  });

  it('validates the applied response of one file', () => {
    const parsed = uploadResponseSchema.safeParse({
      stage: 'applied',
      uploadId: '0193b2c4-0000-7000-8000-000000000010',
      alreadyImported: false,
      counts: { observations: 5, newContacts: 1, newPolicies: 2, updatedPolicies: 3 },
    });
    expect(parsed.success).toBe(true);
  });

  it('orders renewals before pending, paid and cancelled reports', () => {
    const kinds = ['cancelled_receipts', 'paid_receipts', 'pending_receipts', 'renewals'] as const;
    expect([...kinds].sort((a, b) => applyOrder(a) - applyOrder(b))).toEqual([
      'renewals',
      'pending_receipts',
      'paid_receipts',
      'cancelled_receipts',
    ]);
  });

  it('warns once per carrier about the recommended reports missing from the batch', () => {
    const recommended = [
      { sourceReport: 'a', title: 'Pólizas por cobrar', screen: 'Reportes › Por cobrar' },
      { sourceReport: 'b', title: 'Pólizas pagadas', screen: 'Reportes › Pólizas pagadas' },
    ];
    const file = (sourceReport: string | null, carrier: string | null): FileInspection => ({
      ...inspection,
      carrier,
      carrierLabel: carrier === null ? null : 'Quálitas',
      sourceReport,
      recommended: carrier === null ? [] : recommended,
    });
    expect(missingReportNotices([file('a', 'qualitas'), file(null, null)])).toEqual([
      'De Quálitas falta *Pólizas pagadas* (Reportes › Pólizas pagadas)',
    ]);
    expect(missingReportNotices([file('a', 'qualitas'), file('b', 'qualitas')])).toEqual([]);
  });
});
