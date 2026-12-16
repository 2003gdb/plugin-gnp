import { describe, expect, it } from 'vitest';
import { parseCarrierFile } from '../../index.ts';
import { parseGnpCobranzaCsv } from './entry.ts';

/** Synthetic 14-digit Luhn-valid numbers (never real client policies). */
const POLICY_LUHN_A = '40000000000002';
const POLICY_LUHN_B = '00380000000006';
const POLICY_C = '10000000000009';

const PENDING_HEADER =
  'No. de Póliza,Ramo,Nombre de cliente,No. de recibo/ Folio,Estatus del recibo,Monto,Periodo desde,Periodo hasta,Conducto,Tipo de recibo';
const PAID_HEADER =
  'No. de Póliza,Ramo,Nombre de cliente,No. de recibo/ Folio,Fecha de pago,Monto,Periodo desde,Periodo hasta,Conducto,Tipo de recibo';
const CANCELLED_HEADER =
  'No. de Póliza,Ramo,Nombre de cliente,No. de recibo/ Folio,Fecha de cancelación,Monto,Periodo desde,Periodo hasta,Conducto';

describe('parseGnpCobranzaCsv', () => {
  it('uses the original GNP export timestamp in Mexico time and skips undated names', async () => {
    const csv = [
      PENDING_HEADER,
      `${POLICY_LUHN_A},Autos,CLIENTE DEMO UNO,001000000001,Pendiente exigible,"$2,345.67 MXN",05 - 03 - 2026,05 - 04 - 2026,Intermediario,Subsecuente`,
    ].join('\r\n');
    const report = await parseCarrierFile(csv, {
      fileName: 'ExportResult-2026-12-09T02_00_00.000Z (1).csv',
    });
    expect(report).toMatchObject({ reportKind: 'pending_receipts', sourceAsOf: '2026-12-08' });
    for (const fileName of ['pendientes.csv', 'ExportResult-2026-02-31T12_00_00.000Z.csv']) {
      expect((await parseCarrierFile(csv, { fileName })).sourceAsOf).toBeNull();
    }
  });

  it('parses a mixed master Pólizas pendientes CSV with BOM, Luhn-valid 14-digit policies, and cleaned status text', () => {
    const csv = [
      `\ufeff${PENDING_HEADER}`,
      `${POLICY_LUHN_A},Autos,CLIENTE DEMO UNO,001000000001,Pendiente  exigible  (),"$2,345.67 MXN",05 - 03 - 2026,05 - 04 - 2026,Intermediario,Subsecuente`,
      `${POLICY_LUHN_B},GMM,CLIENTE DEMO DOS,001000000002,Rechazo  Definitivo (),` +
        `"$12,500.00 MXN",10 - 03 - 2026,10 - 06 - 2026,Banco,Subsecuente`,
    ].join('\r\n');

    const result = parseGnpCobranzaCsv(csv);
    expect(result.carrier).toBe('gnp');
    expect(result.reportKind).toBe('pending_receipts');
    expect(result.detectionMode).toBe('exact');
    expect(result.guardrails).toEqual([]);
    expect(result.rowErrors).toEqual([]);
    expect(result.fileSha256).toMatch(/^[0-9a-f]{64}$/u);
    expect(result.receipts).toHaveLength(2);

    expect(result.receipts[0]).toMatchObject({
      policyNumber: POLICY_LUHN_A,
      folio: '001000000001',
      lineOfBusiness: 'autos',
      status: 'pending',
      rawCarrierStatus: 'Pendiente exigible',
      amountCentavos: 234567,
      currency: 'MXN',
      periodStart: '2026-03-05',
      periodEnd: '2026-04-05',
      channel: 'agent_collection',
      isAdditionalContribution: false,
      sourceRowNumber: 2,
    });

    expect(result.receipts[1]).toMatchObject({
      policyNumber: POLICY_LUHN_B,
      lineOfBusiness: 'gastos_medicos',
      rawCarrierStatus: 'Rechazo Definitivo',
      channel: 'bank_debit',
      amountCentavos: 1250000,
    });
  });

  it('parses Pólizas pagadas including negative refund amounts and 1-day Vida Aportación adicional', () => {
    const csv = [
      PAID_HEADER,
      `${POLICY_LUHN_A},Autos,PERSONA SINTETICA UNO,002000000001,12 - 03 - 2026,"-$450.25 MXN",01 - 03 - 2026,01 - 04 - 2026,Banco,Endoso`,
      `${POLICY_LUHN_B},Vida,PERSONA SINTETICA DOS,002000000002,15 - 03 - 2026,"$5,000.00 MXN",15 - 03 - 2026,15 - 03 - 2026,Intermediario,Aportación adicional`,
      `${POLICY_C},Vida,PERSONA SINTETICA TRES,002000000003,16 - 03 - 2026,"$1,000.00 MXN",16 - 03 - 2026,17 - 03 - 2026,Intermediario,Subsecuente`,
    ].join('\n');

    const result = parseGnpCobranzaCsv(csv);
    expect(result.reportKind).toBe('paid_receipts');
    expect(result.detectionMode).toBe('exact');
    expect(result.receipts).toHaveLength(3);

    expect(result.receipts[0]).toMatchObject({
      amountCentavos: -45025,
      paymentDate: '2026-03-12',
      status: 'paid',
      isAdditionalContribution: false,
    });
    expect(result.receipts[1]).toMatchObject({
      lineOfBusiness: 'vida',
      receiptType: 'Aportación adicional',
      isAdditionalContribution: true,
    });
    expect(result.receipts[2]).toMatchObject({
      isAdditionalContribution: true,
    });
  });

  it('parses 9-column Pólizas canceladas at receipt level', () => {
    const csv = [
      CANCELLED_HEADER,
      `${POLICY_LUHN_A},Autos,CLIENTE DEMO CUATRO,003000000001,20 - 03 - 2026,"$1,800.00 MXN",01 - 03 - 2026,01 - 04 - 2026,Intermediario`,
    ].join('\n');

    const result = parseGnpCobranzaCsv(csv);
    expect(result.reportKind).toBe('cancelled_receipts');
    expect(result.detectionMode).toBe('exact');
    expect(result.receipts).toHaveLength(1);
    expect(result.receipts[0]).toMatchObject({
      status: 'cancelled',
      cancellationDate: '2026-03-20',
      receiptType: null,
    });
  });

  it('flags IBM WebSEAL <SCRIPT> preamble and empty_report on 0-row exports', () => {
    const csv = [
      '<SCRIPT LANGUAGE="JavaScript">document.cookie="IV_JCT=%2Fgnp; path=/";</SCRIPT>',
      '<SCRIPT LANGUAGE="JavaScript">document.cookie="IV_JCT=%2Fgnp2; path=/";</SCRIPT>',
      '<SCRIPT LANGUAGE="JavaScript">document.cookie="IV_JCT=%2Fgnp3; path=/";</SCRIPT>',
      '<SCRIPT LANGUAGE="JavaScript">document.cookie="IV_JCT=%2Fgnp4; path=/";</SCRIPT>',
      '<SCRIPT LANGUAGE="JavaScript">document.cookie="IV_JCT=%2Fgnp5; path=/";</SCRIPT>',
      PENDING_HEADER,
    ].join('\r\n');

    const result = parseGnpCobranzaCsv(csv);
    expect(result.detectionMode).toBe('exact');
    expect(result.reportKind).toBe('pending_receipts');
    expect(result.receipts).toEqual([]);
    expect(result.guardrails).toContain('webseal_preamble_stripped');
    expect(result.guardrails).toContain('empty_report');
  });

  it('detects F1 (100% Intermediario + Pendiente exigible) and F2 (100% Banco + Rechazo Definitivo) filtered subsets', () => {
    const f1Csv = [
      PENDING_HEADER,
      `${POLICY_LUHN_A},Autos,CLIENTE F1 UNO,004000000001,Pendiente exigible,"$1,000.00 MXN",01 - 03 - 2026,01 - 04 - 2026,Intermediario,Subsecuente`,
      `${POLICY_LUHN_B},Vida,CLIENTE F1 DOS,004000000002,Pendiente exigible ()," $2,000.00 MXN",01 - 03 - 2026,01 - 04 - 2026,Intermediario,Subsecuente`,
    ].join('\n');

    const f1 = parseGnpCobranzaCsv(f1Csv);
    expect(f1.guardrails).toContain('filtered_subset_suspected');

    const f2Csv = [
      PENDING_HEADER,
      `${POLICY_LUHN_A},Autos,CLIENTE F2 UNO,005000000001,Rechazo Definitivo,"$1,000.00 MXN",01 - 03 - 2026,01 - 04 - 2026,Banco,Subsecuente`,
      `${POLICY_LUHN_B},GMM,CLIENTE F2 DOS,005000000002,Rechazo Definitivo ()," $2,000.00 MXN",01 - 03 - 2026,01 - 04 - 2026,Banco,Subsecuente`,
    ].join('\n');

    const f2 = parseGnpCobranzaCsv(f2Csv);
    expect(f2.guardrails).toContain('filtered_subset_suspected');
  });

  it('isolates row errors, flags scientific notation and duplicate folios, and leaks ZERO PII in errors/guardrails', () => {
    const secretClientName = 'NOMBRE PRIVADO SINTETICO ZETA';
    const csv = [
      PENDING_HEADER,
      `3.4821E+13,Autos,${secretClientName},006000000001,Pendiente exigible,"$1,500.00 MXN",01 - 03 - 2026,01 - 04 - 2026,Intermediario,Subsecuente`,
      `${POLICY_LUHN_A},Autos,CLIENTE VALIDO UNO,006000000002,Pendiente exigible,"$1,500.00 MXN",01 - 03 - 2026,01 - 04 - 2026,Intermediario,Subsecuente`,
      `${POLICY_LUHN_B},GMM,CLIENTE DUPLICADO,006000000002,Rechazo Definitivo,"$2,500.00 MXN",01 - 03 - 2026,01 - 04 - 2026,Banco,Subsecuente`,
      `${POLICY_C},Vida,CLIENTE FECHA MALA,006000000004,Pendiente,"$900.00 MXN",30 - 02 - 2026,01 - 04 - 2026,Banco,Subsecuente`,
      `${POLICY_LUHN_B},GMM,CLIENTE VALIDO DOS,006000000005,Rechazo Definitivo,"$3,200.00 MXN",01 - 03 - 2026,01 - 04 - 2026,Banco,Subsecuente`,
    ].join('\n');

    const result = parseGnpCobranzaCsv(csv);
    expect(result.receipts).toHaveLength(2);
    expect(result.stats).toEqual({
      totalDataRows: 5,
      parsedRows: 2,
      skippedRows: 3,
      errorCount: 3,
      duplicateFolioCount: 1,
    });
    expect(result.guardrails).toContain('scientific_notation_corrupted');
    expect(result.guardrails).toContain('duplicate_folio_in_file');
    expect(result.guardrails).toContain('partial_row_errors');
    expect(result.rowErrors).toEqual([
      { row: 2, column: 'policyNumber', code: 'scientific_notation_corrupted' },
      { row: 4, column: 'folio', code: 'duplicate_folio' },
      { row: 5, column: 'periodStart', code: 'invalid_date' },
    ]);

    const serializedDiagnostics = JSON.stringify({
      rowErrors: result.rowErrors,
      guardrails: result.guardrails,
    });
    expect(serializedDiagnostics).not.toContain(secretClientName);
    expect(serializedDiagnostics).not.toContain('3.4821E+13');
    expect(serializedDiagnostics).not.toContain('006000000002');
    expect(serializedDiagnostics).not.toContain('30 - 02 - 2026');
  });

  it('requires confirmation on renamed headers and parses cleanly once confirmed', async () => {
    const renamedCsv = [
      'Poliza,Ramo,Cliente,Folio,Estatus,Monto,Periodo desde,Periodo hasta,Conducto,Tipo de recibo',
      `${POLICY_LUHN_A},Autos,CLIENTE FALLBACK,007000000001,Pendiente exigible,"$1,200.00 MXN",01 - 03 - 2026,01 - 04 - 2026,Intermediario,Subsecuente`,
      `${POLICY_LUHN_B},GMM,CLIENTE FALLBACK DOS,007000000002,Rechazo Definitivo,"$2,400.00 MXN",01 - 03 - 2026,01 - 04 - 2026,Banco,Subsecuente`,
    ].join('\n');

    const firstPass = await parseCarrierFile(renamedCsv, { fileName: 'pendientes.csv' });
    expect(firstPass.detectionMode).toBe('fallback_needs_confirmation');
    expect(firstPass.reportKind).toBe('pending_receipts');
    expect(firstPass.guardrails).toContain('header_fallback_used');
    expect(firstPass.receipts).toEqual([]);
    expect(firstPass.stats.totalDataRows).toBe(2);

    const confirmedMapping = Object.fromEntries(
      firstPass.proposedMapping.map((entry) => [entry.canonicalField, entry.matchedHeader]),
    );
    const secondPass = await parseCarrierFile(renamedCsv, {
      fileName: 'pendientes.csv',
      confirmedReportKind: 'pending_receipts',
      confirmedMapping,
    });
    expect(secondPass.detectionMode).toBe('exact');
    expect(secondPass.guardrails).toContain('header_fallback_used');
    expect(secondPass.receipts).toHaveLength(2);
    expect(secondPass.receipts[0]).toMatchObject({ policyNumber: POLICY_LUHN_A });
  });
});
