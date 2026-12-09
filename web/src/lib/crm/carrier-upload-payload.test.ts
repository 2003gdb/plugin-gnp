import { describe, expect, it } from 'vitest';
import type { ParsedCarrierFileResult } from '@/lib/carrier-import/types';
import {
  buildApplyUploadPayload,
  evaluateUploadStage,
  inspectUploadedFile,
  sortFilesForApply,
  toDbCarrierReceiptStatus,
} from './carrier-upload-payload';

function parsedResult(overrides: Partial<ParsedCarrierFileResult> = {}): ParsedCarrierFileResult {
  return {
    carrier: 'gnp',
    reportKind: 'pending_receipts',
    detectionMode: 'exact',
    proposedMapping: [],
    headerSignature: 'sig-1',
    fileSha256: 'a'.repeat(64),
    receipts: [],
    renewals: [],
    rowErrors: [],
    guardrails: [],
    stats: {
      totalDataRows: 1,
      parsedRows: 1,
      skippedRows: 0,
      errorCount: 0,
      duplicateFolioCount: 0,
    },
    ...overrides,
  };
}

describe('carrier upload payload & guardrails', () => {
  it('maps raw carrier receipt statuses strictly to SQL CHECK values', () => {
    expect(toDbCarrierReceiptStatus({ reportKind: 'paid_receipts', rawCarrierStatus: null })).toBe(
      'pagado',
    );
    expect(
      toDbCarrierReceiptStatus({ reportKind: 'cancelled_receipts', rawCarrierStatus: null }),
    ).toBe('cancelado');
    expect(
      toDbCarrierReceiptStatus({
        reportKind: 'pending_receipts',
        rawCarrierStatus: 'RECHAZO DEFINITIVO',
      }),
    ).toBe('rechazado');
    expect(
      toDbCarrierReceiptStatus({
        reportKind: 'pending_receipts',
        rawCarrierStatus: 'PENDIENTE EXIGIBLE',
      }),
    ).toBe('pendiente_exigible');
    expect(
      toDbCarrierReceiptStatus({ reportKind: 'pending_receipts', rawCarrierStatus: 'PENDIENTE' }),
    ).toBe('pendiente');
    expect(
      toDbCarrierReceiptStatus({ reportKind: 'pending_receipts', rawCarrierStatus: 'OTRO TEXTO' }),
    ).toBe('otro');
  });

  it('blocks scientific notation, unrecognized, and empty files even when confirmGuardrails is true', () => {
    for (const bad of [
      parsedResult({ guardrails: ['scientific_notation_corrupted'] }),
      parsedResult({ detectionMode: 'unrecognized', carrier: null, reportKind: null }),
      parsedResult({ guardrails: ['empty_report'] }),
    ]) {
      expect(evaluateUploadStage([{ fileName: 'reporte.csv', parsed: bad }], true)).toBe('blocked');
    }
  });

  it('asks confirmation for filtered subset or fallback mapping unless confirmGuardrails is true', () => {
    const subset = parsedResult({ guardrails: ['filtered_subset_suspected'] });
    const fallback = parsedResult({ detectionMode: 'fallback_needs_confirmation' });

    expect(evaluateUploadStage([{ fileName: 'a.csv', parsed: subset }], false)).toBe(
      'needs_confirmation',
    );
    expect(evaluateUploadStage([{ fileName: 'a.csv', parsed: subset }], true)).toBe('ready');
    expect(evaluateUploadStage([{ fileName: 'b.csv', parsed: fallback }], false)).toBe(
      'needs_confirmation',
    );
    expect(evaluateUploadStage([{ fileName: 'b.csv', parsed: fallback }], true)).toBe('ready');
  });

  it('blocks a report with duplicate folios even if the user confirms the preview', () => {
    const file = {
      fileName: 'duplicados.csv',
      parsed: parsedResult({ guardrails: ['duplicate_folio_in_file'] }),
    };
    expect(evaluateUploadStage([file], true)).toBe('blocked');
    expect(inspectUploadedFile(file).guidance).toContain(
      'El reporte tiene folios repetidos. Revisa el archivo de origen antes de continuar.',
    );
  });

  it('orders renewals before pending, paid, and cancelled receipts for apply', () => {
    const ordered = sortFilesForApply([
      { fileName: 'cancel.csv', parsed: parsedResult({ reportKind: 'cancelled_receipts' }) },
      { fileName: 'paid.csv', parsed: parsedResult({ reportKind: 'paid_receipts' }) },
      { fileName: 'pending.csv', parsed: parsedResult({ reportKind: 'pending_receipts' }) },
      { fileName: 'ren.xlsx', parsed: parsedResult({ reportKind: 'renewals' }) },
    ]);
    expect(ordered.map((f) => f.parsed.reportKind)).toEqual([
      'renewals',
      'pending_receipts',
      'paid_receipts',
      'cancelled_receipts',
    ]);
  });

  it('emits PII-free inspection guidance and maps fallback detection mode to fallback_confirmed', () => {
    const fallback = parsedResult({
      detectionMode: 'fallback_needs_confirmation',
      guardrails: ['header_fallback_used'],
    });
    const inspected = inspectUploadedFile({ fileName: 'pendientes.csv', parsed: fallback });
    expect(inspected.guidance).toHaveLength(1);
    expect(buildApplyUploadPayload({ fileName: 'pendientes.csv', parsed: fallback })).toMatchObject(
      {
        detection_mode: 'fallback_confirmed',
        report_kind: 'pending_receipts',
      },
    );
  });
});
