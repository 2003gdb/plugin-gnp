import { describe, expect, it } from 'vitest';
import type { ParsedCarrierFileResult } from '@/lib/carrier-import/types';
import {
  buildApplyUploadPayload,
  evaluateUploadStage,
  toDbCarrierReceiptStatus,
} from './carrier-upload-payload';
import { inspectUploadedFile } from './carrier-upload-inspection';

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
    policyCancellations: [],
    issuedPolicies: [],
    sourceReport: 'gnp_pendientes',
    insurerLabel: 'GNP',
    sourceAsOf: null,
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
      parsedResult({ insurerLabel: null }),
      parsedResult({ sourceReport: null }),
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

  it('refuses to build a payload for a file without carrier, report or label (no silent defaults)', () => {
    for (const parsed of [
      parsedResult({ carrier: null }),
      parsedResult({ reportKind: null }),
      parsedResult({ sourceReport: null }),
      parsedResult({ insurerLabel: null }),
    ]) {
      expect(() => buildApplyUploadPayload({ fileName: 'x.csv', parsed })).toThrow();
    }
  });

  it('sends insurer_label, source_report and all three row arrays', () => {
    const payload = buildApplyUploadPayload({ fileName: 'x.csv', parsed: parsedResult() });
    expect(payload).toMatchObject({
      carrier: 'gnp',
      insurer_label: 'GNP',
      report_kind: 'pending_receipts',
      source_report: 'gnp_pendientes',
      receipts: [],
      renewals: [],
      policy_cancellations: [],
      issued_policies: [],
    });
  });

  it('maps extra, raw_carrier_status and policy cancellations into the payload', () => {
    const payload = buildApplyUploadPayload({
      fileName: 'q.xls',
      parsed: parsedResult({
        carrier: 'qualitas',
        insurerLabel: 'Quálitas',
        reportKind: 'policy_cancellations',
        sourceReport: 'qualitas_canceladas',
        renewals: [
          {
            carrier: 'qualitas',
            reportKind: 'renewals',
            lineOfBusiness: 'autos',
            policyholderName: 'ANA',
            policyholderNameKey: 'ANA',
            policyholderNameTokens: 'ANA',
            vehicleDescription: null,
            lowMileageBadge: null,
            coverageStartDate: null,
            coverageEndDate: '2026-12-31',
            status: 'por_renovar',
            rawCarrierStatus: 'POR VENCER',
            rejectionReason: null,
            policyNumber: '1234567890',
            policyVersion: null,
            paymentFrequency: null,
            channel: 'unknown',
            rawChannel: '',
            previousPremiumCentavos: null,
            newPremiumCentavos: null,
            currency: 'MXN',
            renewedPolicyNumber: null,
            isAdditionalContribution: false,
            sourceRowNumber: 7,
            rawRow: {},
            extra: { model_year: '2022' },
          },
        ],
        policyCancellations: [
          {
            carrier: 'qualitas',
            reportKind: 'policy_cancellations',
            policyNumber: '1234567890',
            clientName: 'ANA',
            clientNameKey: 'ANA',
            cancelledOn: '2026-12-01',
            causeCode: 'CANC.AFP',
            causeText: null,
            premiumCentavos: -123456,
            currency: 'MXN',
            paymentFrequency: 'M',
            sourceRowNumber: 17,
            extra: { endorsement: '000123' },
          },
        ],
      }),
    });
    expect(payload).toMatchObject({
      renewals: [
        { raw_carrier_status: 'POR VENCER', start_on: null, extra: { model_year: '2022' } },
      ],
      policy_cancellations: [
        {
          policy_number: '1234567890',
          cancelled_on: '2026-12-01',
          cause_code: 'CANC.AFP',
          premium_centavos: -123456,
          extra: { endorsement: '000123' },
        },
      ],
    });
  });

  it('maps issued-policy rows (base and endorsement) into the issued_policies list', () => {
    const payload = buildApplyUploadPayload({
      fileName: 'e.xls',
      parsed: parsedResult({
        carrier: 'qualitas',
        insurerLabel: 'Quálitas',
        reportKind: 'issued_policies',
        sourceReport: 'qualitas_emitidas',
        issuedPolicies: [
          {
            carrier: 'qualitas',
            reportKind: 'issued_policies',
            policyNumber: '1000000001',
            endorsement: '000000',
            clientName: 'ANA',
            clientNameKey: 'ANA',
            lineOfBusiness: 'autos',
            issuedOn: '2026-12-01',
            startOn: '2026-12-02',
            totalPremiumCentavos: 1245371,
            currency: 'MXN',
            sourceRowNumber: 18,
            extra: { tipo_operacion: 'Poliza', usuario: 'MAESTRA' },
          },
        ],
      }),
    });
    expect(payload).toMatchObject({
      report_kind: 'issued_policies',
      issued_policies: [
        {
          policy_number: '1000000001',
          endorsement: '000000',
          line: 'autos',
          issued_on: '2026-12-01',
          start_on: '2026-12-02',
          premium_centavos: 1245371,
          source_row_number: 18,
          extra: { tipo_operacion: 'Poliza', usuario: 'MAESTRA' },
        },
      ],
    });
  });
});
