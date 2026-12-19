import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { draftContact, groupPeople } from './build';
import { cancelled, isCancellationText, policyNumberOf, validRfcOrBase } from './checks';
import {
  deduceCorrectedVin,
  deduceEndOn,
  deducePaymentFrequency,
  extractEmbeddedDate,
  isValidIsoVin,
  parseTolerantDate,
  reconcilePremiums,
} from './deduce';
import { buildPortfolio } from './portfolio';
import { looksLikeName } from './portfolio-values';
import { normKey, parseSheet, type SourceRow } from './sheet';

function row(sheet: string, n: number, cells: Record<string, string>): SourceRow {
  return {
    sheet,
    row: n,
    cells: Object.entries(cells).map(([title, value], i) => ({
      col: String.fromCharCode(65 + i),
      key: normKey(title),
      title,
      value,
      formula: null,
    })),
  };
}

describe('VIN ISO 3779 recovery', () => {
  it('validates ISO 3779 check digit and recovers 1-typo VINs from note columns', () => {
    expect(isValidIsoVin('3GNCJ7CE4HL248459')).toBe(true);
    expect(isValidIsoVin('3GMCJ7CE4HL248459')).toBe(false);
    expect(isValidIsoVin('3N1ON7AD8JK404038')).toBe(false); // illegal letter O

    const res = deduceCorrectedVin('3GMCJ7CE4HL248459', ['3GNCJ7CE4HL248459']);
    expect(res).toEqual({ vin: '3GNCJ7CE4HL248459', recoveredFrom: '3GNCJ7CE4HL248459' });

    // Does not overwrite if candidate fails ISO 3779 or is unrelated (Hamming > 2)
    expect(deduceCorrectedVin('JTD8AEDE8NJ05437', ['JTD8AEDE8NJ05437']).recoveredFrom).toBeNull();
    expect(deduceCorrectedVin('3GMCJ7CE4HL248459', ['3VW1V49M7FM019702']).recoveredFrom).toBeNull();
  });
});

describe('tolerant dates and inverted end_on', () => {
  it('parses missing slashes, 5-digit year typos and impossible Feb-31 anchored to start_on', () => {
    expect(parseTolerantDate('0904/2026')).toBe('2026-04-09');
    expect(parseTolerantDate('18/08/20267', '2026-08-18')).toBe('2027-08-18');
    expect(parseTolerantDate('31/02/2027', '2026-03-31')).toBe('2027-03-31');
    expect(parseTolerantDate('145.48')).toBeNull();
    expect(parseTolerantDate('PAGADA')).toBeNull();
  });

  it('recovers inverted annual end dates and omits ambiguous ones', () => {
    expect(
      deduceEndOn('2026-10-26', '2026-10-26', { line: 'autos', paymentFrequency: 'ANUAL' }),
    ).toBe('2027-10-26');
    expect(
      deduceEndOn('2026-04-25', '2026-04-24', { line: 'autos', paymentFrequency: 'ANUAL' }),
    ).toBe('2027-04-24');
    expect(
      deduceEndOn('2026-08-15', '2026-03-01', { line: 'autos', paymentFrequency: 'ANUAL' }),
    ).toBeNull();
    expect(
      deduceEndOn('2026-10-26', '2026-10-26', { line: 'vida', paymentFrequency: 'ANUAL' }),
    ).toBeNull();
  });

  it('extracts embedded DD/MM/YYYY cancellation dates within policy window', () => {
    expect(extractEmbeddedDate('CANCELADA POR NTU 27/05/2026', '2026-04-01', '2027-04-01')).toBe(
      '2026-05-27',
    );
    expect(extractEmbeddedDate('CANCELADA POR NTU', '2026-04-01', '2027-04-01')).toBeNull();
  });
});

describe('payment frequency canonicalization & voting', () => {
  it('treats CONTADO and ANUAL as equivalent and resolves conflicts by multi-signal voting', () => {
    expect(
      deducePaymentFrequency(['CONTADO', 'ANUAL'], {
        paymentsCount: 1,
        netPremium: 5000,
        surcharge: 0,
        totalPremium: 6588.8,
        tax: 908.8,
        fee: 680,
        notesText: '',
      }),
    ).toBe('ANUAL');

    // CONTADO vs MENSUAL with 12 payments & 9% surcharge -> MENSUAL
    expect(
      deducePaymentFrequency(['CONTADO', 'MENSUAL'], {
        paymentsCount: 12,
        netPremium: 5000,
        surcharge: 450,
        totalPremium: 7110.8,
        tax: 980.8,
        fee: 680,
        notesText: '',
      }),
    ).toBe('MENSUAL');

    // ANUAL vs BIANUAL with 2 payments + BIANUAL note -> BIANUAL
    expect(
      deducePaymentFrequency(['ANUAL', 'BIANUAL'], {
        paymentsCount: 2,
        netPremium: 15000,
        surcharge: 750,
        totalPremium: 19058.8,
        tax: 2628.8,
        fee: 680,
        notesText: 'PÓLIZA BIANUAL',
      }),
    ).toBe('BIANUAL');
  });
});

describe('IVA 16% premium reconciliation & commission recovery', () => {
  it('fixes sign-flipped surcharge (Rule A)', () => {
    const out = reconcilePremiums({
      line: 'autos',
      paymentFrequency: 'ANUAL',
      net: 11265.9,
      fee: 670,
      surcharge: 225.32,
      tax: 1873.69,
      total: 13584.27,
      commission: 1126.59,
      commissionFormula: null,
      netCol: 'K',
    });
    expect(out.surcharge).toBe(-225.32);
  });

  it('fixes net copied from total or zero and cascades commission (Rule B)', () => {
    const out = reconcilePremiums({
      line: 'autos',
      paymentFrequency: 'MENSUAL',
      net: 0,
      fee: 680,
      surcharge: 1227.42,
      tax: 2487.29,
      total: 18032.74,
      commission: null,
      commissionFormula: '=AK451*0.1',
      netCol: 'AK',
    });
    expect(out.net).toBe(13638.03);
    expect(out.commission).toBe(1363.8);
  });

  it('fixes omitted standard surcharge (Rule C) and drifted fee (Rule D)', () => {
    const sur = reconcilePremiums({
      line: 'autos',
      paymentFrequency: 'MENSUAL',
      net: 11357.43,
      fee: 680,
      surcharge: 0,
      tax: 2089.54,
      total: 15149.14,
      commission: 1135.74,
      commissionFormula: null,
      netCol: 'AK',
    });
    expect(sur.surcharge).toBe(1022.17);

    const fee = reconcilePremiums({
      line: 'autos',
      paymentFrequency: 'ANUAL',
      net: 11064.07,
      fee: 680,
      surcharge: 0,
      tax: 1874.25,
      total: 13588.32,
      commission: 1106.41,
      commissionFormula: null,
      netCol: 'AK',
    });
    expect(fee.fee).toBe(650);
  });

  it('recomputes commission when formula references a date column (=AH*0.1)', () => {
    const out = reconcilePremiums({
      line: 'autos',
      paymentFrequency: 'ANUAL',
      net: 6990.37,
      fee: 670,
      surcharge: 0,
      tax: 1225.66,
      total: 8886.03,
      commission: 4660.1,
      commissionFormula: '=AH59*0.1',
      netCol: 'AI',
    });
    expect(out.commission).toBe(699.04);
  });
});

describe('sheet.ts formula safety, row completeness & semantic cancellation', () => {
  it('never serializes uncached formulas as JSON and drops template rows without anchors', () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('GNP');
    ws.addRow(['AGENTE']);
    ws.addRow(['ESTRUCTURA']);
    ws.addRow([]);
    ws.addRow([
      'C.P.',
      'FECHA DE INICIO',
      'FECHA DE FINAL',
      'POLIZA ACTUAL',
      'PRIMA NETA',
      'COMISIÓN',
      'NUMERO DE PÓLIZA',
    ]);
    // Ghost row: only CP + two dates -> must be dropped
    ws.addRow(['7700', '2026-01-02', '2027-01-02', null, null, null, null]);
    // Valid row with uncached formula on COMISIÓN and uncached sharedFormula on NUMERO DE PÓLIZA
    const valid = ws.addRow([
      '14410',
      '2026-01-31',
      '2027-01-31',
      '9670058888',
      6789.12,
      null,
      null,
    ]);
    valid.getCell(6).value = { formula: 'E6*0.1' };
    valid.getCell(7).value = { sharedFormula: 'G5' };

    const parsed = parseSheet(ws);
    expect(parsed.records).toHaveLength(1);
    const cells = Object.fromEntries(parsed.records[0]?.cells.map((c) => [c.key, c.value]) ?? []);
    expect(cells['COMISION']).toBe('678.91');
    expect(cells['NUMERO DE POLIZA']).toBeUndefined();
    expect(JSON.stringify(parsed.records)).not.toContain('sharedFormula');
  });

  it('distinguishes real cancellation text from operational notes and cleans RFC/policy', () => {
    expect(isCancellationText('CANCELADA POR NTU 27/05/2026')).toBe(true);
    expect(isCancellationText('DOMICILIAR')).toBe(false);
    expect(isCancellationText('CORREGIR SERIE')).toBe(false);
    expect(cancelled(row('GNP', 10, { 'O.T. DE CANC.': 'DOMICILIAR' }))).toBe(false);
    expect(cancelled(row('GNP', 11, { 'O.T. DE CANC.': 'CANCELADA POR NTU' }))).toBe(true);
    expect(validRfcOrBase('LR3K407914')).toBe(false);
    expect(validRfcOrBase('PEAA800101')).toBe(true);
    expect(
      policyNumberOf(row('GNP', 12, { 'NUMERO DE PÓLIZA': '{"sharedFormula":"BH424"}' })),
    ).toBeNull();
    expect(looksLikeName('PAGADA')).toBe(false);
    expect(looksLikeName('TFCA P6')).toBe(false);
    expect(looksLikeName('TRANSPORTES DEL NORTE S.A. DE C.V.')).toBe(true);
  });

  it('groups contacts by name + RFC base and omits engine numbers copied into RFC', () => {
    const r1 = row('GNP', 1, {
      'NOMBRE TIT': 'ISRAEL',
      'PATERNO TIT': 'SOLEDAD',
      'MATERNO TIT': 'GUZMAN',
      'R.F.C. TIT': 'SOGI850305JV5',
      'POLIZA ACTUAL': '100001',
      'FECHA DE INICIO': '2026-05-01',
      'FECHA DE FINAL': '2027-05-01',
    });
    const r2 = row('QUALITAS', 2, {
      'NOMBRE TIT': 'ISRAEL',
      'PATERNO TIT': 'SOLEDAD',
      'MATERNO TIT': 'GUZMAN',
      'R.F.C. TIT': 'SOGI850305',
      'NUMERO DE PÓLIZA': '9670031630',
      'FECHA DE INICIO': '2025-05-01',
      'FECHA DE FINAL': '2026-05-01',
    });
    const r3 = row('GNP', 3, {
      'NOMBRE TIT': 'JUAN',
      'PATERNO TIT': 'BUSTAMANTE',
      'R.F.C. TIT': 'LR3K407914',
      MOTOR: 'LR3K407914',
      'POLIZA ACTUAL': '200002',
    });
    const groups = groupPeople([r1, r2, r3]);
    expect(groups).toHaveLength(2);
    const israel = draftContact(groups[0] ?? [], {
      batch: 'b',
      fileSha256: 's',
      today: '2026-12-19',
    });
    const juan = draftContact(groups[1] ?? [], {
      batch: 'b',
      fileSha256: 's',
      today: '2026-12-19',
    });
    expect(israel.rfc).toBe('SOGI850305JV5');
    expect(juan.rfc).toBeNull();
  });

  it('moves operational O.T. DE CANC. notes to observations and repairs VIN in portfolio build', () => {
    const r = row('GNP', 447, {
      'NOMBRE TIT': 'ANA',
      'PATERNO TIT': 'PEREZ',
      'R.F.C. TIT': 'PEAA800101AB1',
      'POLIZA ACTUAL': '00000711111111',
      SERIE: '3GMCJ7CE4HL248459',
      'O.T. DE CANC.': 'CORREGIR SERIE',
      'FECHA DE CANC.': '3GNCJ7CE4HL248459',
      'FECHA DE INICIO': '2026-04-01',
      'FECHA DE FINAL': '2026-04-01',
      'FORMA DE PAGO': 'CONTADO',
      'FORMA DE PAGO (col BL)': 'ANUAL',
      'NO. PAGOS': '1',
      'FECHA DE PAGO': 'PAGADA',
      'ESTATUS DEL PAGO': 'PENDIENTE',
    });
    const draft = draftContact([r], { batch: 'b', fileSha256: 's', today: '2026-12-19' });
    const built = buildPortfolio([r], [draft], {
      batch: 'pb',
      contactsBatch: 'b',
      today: '2026-12-19',
    });
    expect(built.payload.vehicles[0]?.fields['vin']).toBe('3GNCJ7CE4HL248459');
    expect(built.payload.policies[0]?.fields).toMatchObject({
      end_on: '2027-04-01',
      payment_frequency: 'ANUAL',
      payment_status: 'PAGADA',
      payment_date: null,
      cancel_ot: null,
      cancel_date: null,
      review_notes: [],
    });
  });
});
