import { describe, expect, it } from 'vitest';
import { escapeCsvFormulaCell, MAX_CSV_BYTES, parseCsv } from './csv.ts';

describe('parseCsv', () => {
  it('strips UTF-8 BOM and parses quoted fields with commas, escaped quotes, and embedded newlines', () => {
    const csv =
      '\ufeffCol A,Col B,Col C\r\n' +
      '"Uno, con coma","Dijo ""hola""","Linea 1\r\nLinea 2"\r\n' +
      'Simple,Valor,Final\n';

    const result = parseCsv(csv);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.headers).toEqual(['Col A', 'Col B', 'Col C']);
    expect(result.headerRowNumber).toBe(1);
    expect(result.websealPreambleStripped).toBe(false);
    expect(result.rows).toEqual([
      { rowNumber: 2, values: ['Uno, con coma', 'Dijo "hola"', 'Linea 1\nLinea 2'] },
      { rowNumber: 4, values: ['Simple', 'Valor', 'Final'] },
    ]);
  });

  it('strips leading IBM WebSEAL <SCRIPT> preamble lines and preserves physical row numbers', () => {
    const webseal = [
      '<SCRIPT LANGUAGE="JavaScript">document.cookie="IV_JCT=%2Fportal; path=/";</SCRIPT>',
      '<SCRIPT LANGUAGE="JavaScript">',
      'var x = 1;',
      '</SCRIPT>',
      '',
      'No. de Póliza,Ramo',
      '40000000000002,Autos',
    ].join('\r\n');

    const result = parseCsv(webseal);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.websealPreambleStripped).toBe(true);
    expect(result.headerRowNumber).toBe(6);
    expect(result.headers).toEqual(['No. de Póliza', 'Ramo']);
    expect(result.rows).toEqual([{ rowNumber: 7, values: ['40000000000002', 'Autos'] }]);
  });

  it('falls back to Windows-1252 when invalid UTF-8 bytes are present', () => {
    // "Póliza,Cancelación\n" encoded in Windows-1252 (0xF3 = 'ó')
    const bytes = new Uint8Array([
      0x50, 0xf3, 0x6c, 0x69, 0x7a, 0x61, 0x2c, 0x43, 0x61, 0x6e, 0x63, 0x65, 0x6c, 0x61, 0x63,
      0x69, 0xf3, 0x6e, 0x0a,
    ]);
    const result = parseCsv(bytes);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.decodedWithFallbackEncoding).toBe(true);
    expect(result.headers).toEqual(['Póliza', 'Cancelación']);
    expect(result.rows).toEqual([]);
  });

  it('rejects unterminated quotes and oversized payloads safely', () => {
    expect(parseCsv('A,B\n"unterminated,2')).toEqual({ ok: false, code: 'unterminated_quote' });
    const oversized = new Uint8Array(MAX_CSV_BYTES + 1);
    expect(parseCsv(oversized)).toEqual({ ok: false, code: 'file_too_large' });
  });
});

describe('escapeCsvFormulaCell', () => {
  it('neutralizes leading formula triggers and leaves normal values untouched', () => {
    expect(escapeCsvFormulaCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(escapeCsvFormulaCell('+525512345678')).toBe("'+525512345678");
    expect(escapeCsvFormulaCell('-450.25')).toBe("'-450.25");
    expect(escapeCsvFormulaCell('@cmd')).toBe("'@cmd");
    expect(escapeCsvFormulaCell('\t123')).toBe("'\t123");
    expect(escapeCsvFormulaCell('\r123')).toBe("'\r123");
    expect(escapeCsvFormulaCell('CLIENTE DEMO')).toBe('CLIENTE DEMO');
    expect(escapeCsvFormulaCell('40000000000002')).toBe('40000000000002');
  });
});
