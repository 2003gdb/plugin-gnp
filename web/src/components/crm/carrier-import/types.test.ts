import { describe, expect, it } from 'vitest';
import type { ReportChecklistGroup } from '@/lib/crm/report-checklist';
import {
  applyOrder,
  buildConfirmedMappingsPayload,
  fieldLabel,
  reportProgress,
  uploadResponseSchema,
  type FileInspection,
} from './types';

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

  it('counts current and selected reports once, independently for each insurer', () => {
    const group: ReportChecklistGroup = {
      carrier: 'qualitas',
      label: 'Quálitas',
      reports: [
        {
          sourceReport: 'pending',
          title: 'Por cobrar',
          screen: 'Por cobrar',
          files: ['xls'],
          isDue: true,
        },
        { sourceReport: 'paid', title: 'Pagadas', screen: 'Pagadas', files: ['xls'], isDue: false },
        {
          sourceReport: 'cancelled',
          title: 'Canceladas',
          screen: 'Canceladas',
          files: ['xls'],
          isDue: true,
        },
      ],
    };
    const qualitas = { carrier: 'qualitas', sourceReport: 'pending' };
    const picks = [qualitas, qualitas, { carrier: 'gnp', sourceReport: 'cancelled' }, null];
    expect(reportProgress(group, picks)).toEqual({
      total: 3,
      covered: 2,
      previouslySaved: 1,
      missing: group.reports.slice(2),
    });
    expect(
      reportProgress(group, [...picks, { carrier: 'qualitas', sourceReport: 'paid' }]),
    ).toMatchObject({
      covered: 2,
      previouslySaved: 0,
    });
  });
});
