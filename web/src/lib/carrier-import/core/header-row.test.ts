import { describe, expect, it } from 'vitest';
import { locateTable } from './header-row.ts';

const GRID: readonly (readonly string[])[] = [
  ['REPORTE DE POLIZAS', '', ''],
  ['', '', ''],
  ['Poliza', 'Cliente', 'Monto'],
  ['1', 'Ana', '10'],
  ['', '', ''],
  ['2', 'Luis', '20'],
  ['TOTAL', '', '30'],
  ['3', 'No', '1'],
];

const isHeader = (cells: readonly string[]): boolean => cells[0] === 'Poliza';

describe('locateTable', () => {
  it('uses the first non-blank row as header by default and skips blank data rows', () => {
    const result = locateTable([['', ''], [' A ', 'B'], ['1', '2'], ['', ''], ['3', '4']]);
    expect(result).toEqual({
      ok: true,
      preambleRows: 0,
      table: {
        headers: ['A', 'B'],
        rows: [
          { rowNumber: 3, values: ['1', '2'] },
          { rowNumber: 5, values: ['3', '4'] },
        ],
      },
    });
  });

  it('skips preamble rows above the header found by the predicate', () => {
    const result = locateTable(GRID, { isHeader });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.preambleRows).toBe(1);
    expect(result.table.headers).toEqual(['Poliza', 'Cliente', 'Monto']);
    expect(result.table.rows[0]).toEqual({ rowNumber: 4, values: ['1', 'Ana', '10'] });
  });

  it('stops at the first blank row or at a totals row when asked', () => {
    const atBlank = locateTable(GRID, { isHeader, stopAtBlank: true });
    expect(atBlank.ok && atBlank.table.rows.map((r) => r.rowNumber)).toEqual([4]);

    const atTotals = locateTable(GRID, { isHeader, isEndRow: (cells) => cells[0] === 'TOTAL' });
    expect(atTotals.ok && atTotals.table.rows.map((r) => r.rowNumber)).toEqual([4, 6]);
  });

  it('reports header_not_found when no row matches or the grid is blank', () => {
    expect(locateTable(GRID, { isHeader: () => false })).toEqual({
      ok: false,
      code: 'header_not_found',
    });
    expect(locateTable([['', ''], []])).toEqual({ ok: false, code: 'header_not_found' });
  });

  it('fails with too_many_rows past the limit', () => {
    const grid = [['H'], ['1'], ['2'], ['3']];
    expect(locateTable(grid, { maxRows: 3 }).ok).toBe(true);
    expect(locateTable(grid, { maxRows: 2 })).toEqual({ ok: false, code: 'too_many_rows' });
  });
});
