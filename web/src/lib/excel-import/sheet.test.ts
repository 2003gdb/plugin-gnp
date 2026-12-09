import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { isIdentifierColumn, normKey, parseSheet } from './sheet';

/** Synthetic 14-digit Luhn-valid number (never a real client policy). */
const GNP_POLICY_14 = '40000000000002'; // Luhn-valid 14-digit starting with 4
const GNP_PREV_14 = '38000000000006'; // Luhn-valid 14-digit starting with 38
const TEST_VISA_16 = '4111111111111111';

function buildWorksheet(headers: string[], values: (string | number | null)[]): ExcelJS.Worksheet {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('GNP');
  ws.addRow(['AGENTE']);
  ws.addRow(['ESTRUCTURA']);
  ws.addRow([]);
  ws.addRow(headers);
  ws.addRow(values);
  return ws;
}

describe('isIdentifierColumn', () => {
  it('recognizes policy, receipt/folio, vehicle, employee/agent and RFC identifier columns', () => {
    for (const header of [
      'POLIZA ACTUAL',
      'NUMERO DE PÓLIZA',
      'POLIZA ANTERIOR',
      'POLIZA RENOVACION',
      'No. de Póliza',
      'No. de recibo/ Folio',
      'No. de recibo/Folio',
      'FOLIO',
      'SERIE',
      'VIN',
      'MOTOR',
      'PLACAS',
      'CLAVE EMPLEADO',
      'CLAVE DE AGENTE',
      'NUMERO PROMOTOR',
      'R.F.C. TIT',
      'R.F.C. COND.',
      'NUMERO DE POLIZA (col BH)',
    ]) {
      expect(isIdentifierColumn(normKey(header)), header).toBe(true);
    }
  });

  it('does not exempt free-text or observation columns', () => {
    for (const header of [
      'OBSERVACIONES',
      'RFC DE CONDUCTOR HABITUAL OBSERVACIONES UBICACIÓN',
      'RECIBO 1',
      'FORMA DE PAGO',
      'ESTATUS DEL PAGO',
      'O.T. DE CANC.',
    ]) {
      expect(isIdentifierColumn(normKey(header)), header).toBe(false);
    }
  });
});

describe('parseSheet card redaction boundaries', () => {
  it('preserves 14-digit Luhn-valid policy numbers and never redacts identifier columns', () => {
    const ws = buildWorksheet(
      [
        'POLIZA ACTUAL',
        'NUMERO DE PÓLIZA',
        'POLIZA ANTERIOR',
        'No. de recibo/ Folio',
        'SERIE',
        'OBSERVACIONES',
      ],
      [
        GNP_POLICY_14,
        TEST_VISA_16,
        GNP_PREV_14,
        TEST_VISA_16,
        '3N1AB7AP0KY000001',
        `RENOVACION ${GNP_POLICY_14} PAGO ${TEST_VISA_16} 09/28`,
      ],
    );
    const parsed = parseSheet(ws);
    expect(parsed.records).toHaveLength(1);
    const cells = Object.fromEntries(parsed.records[0]?.cells.map((c) => [c.key, c.value]) ?? []);
    expect(cells['POLIZA ACTUAL']).toBe(GNP_POLICY_14);
    expect(cells['NUMERO DE POLIZA']).toBe(TEST_VISA_16);
    expect(cells['POLIZA ANTERIOR']).toBe(GNP_PREV_14);
    expect(cells['NO. DE RECIBO/ FOLIO']).toBe(TEST_VISA_16);
    expect(cells['SERIE']).toBe('3N1AB7AP0KY000001');
    expect(cells['OBSERVACIONES']).toBe(
      `RENOVACION ${GNP_POLICY_14} PAGO [tarjeta eliminada] [vencimiento eliminado]`,
    );
    expect(parsed.redactedCells).toBe(1);
  });
});
