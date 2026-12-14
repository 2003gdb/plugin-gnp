import { describe, expect, it } from 'vitest';
import { CARRIERS } from '@/lib/carrier-import/registry';
import type { ParsedCarrierFileResult } from '@/lib/carrier-import/types';
import { inspectUploadedFile, unrecognizedMessage } from './carrier-upload-inspection';

function parsed(overrides: Partial<ParsedCarrierFileResult> = {}): ParsedCarrierFileResult {
  return {
    carrier: null,
    reportKind: null,
    sourceReport: null,
    insurerLabel: null,
    detectionMode: 'unrecognized',
    proposedMapping: [],
    headerSignature: '',
    fileSha256: '',
    receipts: [],
    renewals: [],
    policyCancellations: [],
    issuedPolicies: [],
    sourceAsOf: null,
    rowErrors: [],
    guardrails: [],
    stats: {
      totalDataRows: 0,
      parsedRows: 0,
      skippedRows: 0,
      errorCount: 0,
      duplicateFolioCount: 0,
    },
    ...overrides,
  };
}

describe('inspectUploadedFile', () => {
  it('lists the recommended reports of every registry carrier for an unrecognized file', () => {
    const message = unrecognizedMessage('datos.xls');
    expect(message.startsWith('No reconocimos *datos.xls*. Sube uno de: ')).toBe(true);
    for (const carrier of CARRIERS) {
      expect(message).toContain(`${carrier.label} · `);
      for (const report of carrier.reports.filter((r) => r.recommended)) {
        expect(message).toContain(report.title);
      }
    }
    expect(inspectUploadedFile({ fileName: 'datos.xls', parsed: parsed() }).guidance).toEqual([
      message,
    ]);
  });

  it('does not add row warnings to an unrecognized file', () => {
    const entry = { fileName: 'datos.xls', parsed: parsed({ guardrails: ['empty_report'] }) };
    expect(inspectUploadedFile(entry).guidance).toEqual([unrecognizedMessage('datos.xls')]);
  });

  it('gives one plain line per file error, including unreadable .xls', () => {
    const line = (fileError: string): readonly string[] =>
      inspectUploadedFile({ fileName: 'a.xls', parsed: parsed({ fileError }) }).guidance;
    expect(line('xls_unreadable')).toHaveLength(1);
    expect(line('empty_file')).toEqual(['El archivo está vacío.']);
    expect(line('file_too_large')).toEqual(['El archivo es demasiado grande.']);
    expect(line('anything_else')).toHaveLength(1);
  });

  it('names the detected carrier and report from the registry', () => {
    const inspected = inspectUploadedFile({
      fileName: 'p.csv',
      parsed: parsed({
        carrier: 'gnp',
        reportKind: 'pending_receipts',
        sourceReport: 'gnp_pendientes',
        insurerLabel: 'GNP',
        detectionMode: 'exact',
      }),
    });
    expect(inspected).toMatchObject({ carrierLabel: 'GNP', reportTitle: 'Pólizas pendientes' });
    expect(inspected.recommended.map((r) => r.sourceReport)).toContain('gnp_pagadas');
  });
});
