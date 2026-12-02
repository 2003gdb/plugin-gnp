import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { contactRow, insurerOf } from './build';
import { planImport } from './plan';

// Synthetic workbook shaped like an agent's Excel: title rows, a two-row header, filler rows.
// No real person; test card number is a public network test card.
const HEADER3 = [
  '',
  '',
  'O.T. DE',
  'POLIZA',
  '',
  '',
  '',
  '',
  'FECHA DE',
  'FECHA DE',
  'PRIMA',
  '',
  '',
  'COMISIÓN',
];
const HEADER4 = [
  'NUM.',
  '',
  'CANC.',
  'ACTUAL',
  'NOMBRE TIT',
  'PATERNO TIT',
  'R.F.C. TIT',
  'TEL.',
  'INICIO',
  'FINAL',
  'NETA',
  'PAQUETE',
  'OBSERVACIONES',
  '',
];

function workbook(rows: (string | number | Date | null)[][]): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('GNP');
  ws.addRow(['AGENTE DE PRUEBA']);
  ws.addRow(['ESTRUCTURA']);
  ws.addRow(HEADER3);
  ws.addRow(HEADER4);
  ws.addRow(['GNP 2026', 1]);
  rows.forEach((r, i) => {
    const added = ws.addRow(r);
    added.getCell(14).value = {
      formula: `K${String(i + 6)}*0.1`,
      result: Number(r[10] ?? 0) * 0.1,
    };
  });
  ws.addRow([99, 99]);
  return wb;
}

const d = (s: string): Date => new Date(`${s}T00:00:00Z`);
const input = { batch: 'test', fileSha256: 'abc', today: '2026-12-01' };

describe('planImport', () => {
  const wb = workbook([
    [
      1,
      1,
      null,
      111,
      'ANA',
      'PEREZ',
      'PEAA800101AB1',
      5511111111,
      d('2026-03-01'),
      d('2027-03-01'),
      1000,
      'AMPLIA',
      null,
    ],
    [
      2,
      2,
      null,
      222,
      'ANA',
      'PEREZ',
      'PEAA800101',
      5511111111,
      d('2025-03-01'),
      d('2026-03-01'),
      900,
      'RC',
      null,
    ],
    [
      3,
      3,
      'CANCELADA',
      333,
      'LUIS',
      'PEREZ',
      'PELU900101AB2',
      5511111111,
      d('2026-05-01'),
      d('2027-05-01'),
      800,
      'AMPLIA',
      'PAGO 4111 1111 1111 1111 09/28',
    ],
    [
      4,
      4,
      null,
      444,
      'SIN',
      'TELEFONO',
      'SITE850101AB3',
      null,
      d('2026-01-01'),
      d('2025-01-01'),
      700,
      'AMPLIA',
      null,
    ],
  ]);
  const plan = planImport(wb, input, new Set());

  it('keeps every cell: client data plus filler equals all cells', () => {
    const c = plan.counts;
    expect(c.cellsInContacts + c.cellsNotData).toBe(c.cellsTotal);
    expect(c.rows).toBe(4);
  });

  it('joins the same person written with two RFC forms, and splits family members', () => {
    expect(plan.counts.contacts).toBe(3);
    const ana = plan.drafts.find((x) => x.name === 'ANA PEREZ');
    expect(ana?.policy_number).toBe('111');
    expect(ana?.client_type).toBe('cliente');
  });

  it('gives a shared phone to the newest policy holder and notes it on both', () => {
    const ana = plan.drafts.find((x) => x.name === 'ANA PEREZ');
    const luis = plan.drafts.find((x) => x.name === 'LUIS PEREZ');
    expect(luis?.wa_id).toBe('525511111111');
    expect(ana?.wa_id).toBeNull();
    expect(ana?.notes.some((n) => n.includes('compartido'))).toBe(true);
  });

  it('removes card data and flags cancelled, inverted and no-phone rows without dropping them', () => {
    expect(plan.counts.redactedCells).toBe(1);
    const all = JSON.stringify(plan.drafts.map((x) => contactRow(x, 'agent')));
    expect(all).not.toMatch(/4111/);
    const sin = plan.drafts.find((x) => x.name === 'SIN TELEFONO');
    expect(sin?.wa_id).toBeNull();
    expect(sin?.notes.join()).toMatch(/fin de vigencia/);
    expect(plan.drafts.find((x) => x.name === 'LUIS PEREZ')?.notes.join()).toMatch(/cancelación/);
  });

  it('never reuses a phone that an existing contact already has', () => {
    const again = planImport(wb, input, new Set(['5215511111111']));
    expect(again.drafts.every((x) => x.wa_id === null)).toBe(true);
  });

  it('keeps the RFC with homoclave and flags the row written without it', () => {
    const ana = plan.drafts.find((x) => x.name === 'ANA PEREZ');
    expect(ana?.rfc).toBe('PEAA800101AB1');
    expect(ana?.notes.join()).toMatch(/RFC sin homoclave/);
    // The newest row lacks the homoclave: the older row's full RFC still wins.
    const flipped = planImport(
      workbook([
        [
          1,
          1,
          null,
          111,
          'ANA',
          'PEREZ',
          'PEAA800101',
          5511111111,
          d('2026-03-01'),
          d('2027-03-01'),
          1000,
          'AMPLIA',
          null,
        ],
        [
          2,
          2,
          null,
          222,
          'ANA',
          'PEREZ',
          'PEAA800101AB1',
          5511111111,
          d('2025-03-01'),
          d('2026-03-01'),
          900,
          'RC',
          null,
        ],
      ]),
      input,
      new Set(),
    );
    expect(flipped.drafts[0]?.rfc).toBe('PEAA800101AB1');
  });

  it('records the insurer of each row, one sheet per insurer', () => {
    expect(plan.drafts.every((x) => x.insurers.join() === 'GNP')).toBe(true);
    expect(plan.drafts.map((x) => contactRow(x, 'agent').insurers)).toContainEqual(['GNP']);
    expect(insurerOf('QUALITAS')).toBe('Quálitas');
    expect(insurerOf(' Quálitas ')).toBe('Quálitas');
    expect(insurerOf('AXA')).toBe('AXA');
  });
});
