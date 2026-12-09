import { describe, expect, it } from 'vitest';
import {
  buildConfirmedMappingsPayload,
  fieldLabel,
  uploadResponseSchema,
  type FileInspection,
} from './types';

describe('Momento 1 upload modal response schemas and mapping payload', () => {
  it('builds confirmedMappings payload keyed by fileName with optional reportKind', () => {
    const files: FileInspection[] = [
      {
        fileName: 'pendientes.csv',
        carrier: 'gnp',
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

  it('validates applied stage responses strictly via Zod', () => {
    const parsed = uploadResponseSchema.safeParse({
      stage: 'applied',
      uploadIds: ['0193b2c4-0000-7000-8000-000000000010'],
      summary: {
        totalFiles: 2,
        newPolicies: 4,
        updatedPolicies: 3,
        newContacts: 2,
        paidReceipts: 10,
        pendingReceipts: 5,
        rejectedReceipts: 1,
        cancelledReceipts: 0,
        renewals: 3,
        alreadyImported: 0,
      },
    });
    expect(parsed.success).toBe(true);
  });
});
