// Builds synthetic Quálitas `.xls` sheets (invented names and numbers) in the exact layouts of the
// real exports: 13-row preamble, merged-cell headers over shifted columns, footer rows.
import { utils, write } from 'xlsx';

/** One sheet row as column -> text; `null` is a blank row. */
export type SheetRow = Readonly<Record<number, string>> | null;

const PREAMBLE: readonly SheetRow[] = [
  null,
  { 6: 'Quálitas', 21: 'OFICINA:', 24: 'SUCURSAL DE PRUEBA' },
  { 21: 'NUM. AGENTE:', 24: '00001' },
  { 6: 'Compañía de Seguros' },
  { 6: 'Calle de Prueba 1', 21: 'AGENTE:', 24: 'AGENTE DE PRUEBA' },
  { 21: 'CALLE:', 24: 'AVENIDA FICTICIA 1' },
  { 21: 'COLONIA:', 24: 'CENTRO' },
  { 8: 'REPORTE DE PÓLIZAS', 21: 'CP; ESTADO:', 24: '01000', 27: 'CIUDAD DE MEXICO' },
  { 21: 'TELÉFONO:', 24: '5500000000' },
  { 6: 'DEL 01 DE DICIEMBRE DEL 2026', 21: 'RFC:', 24: 'XXXX-000000-AA0' },
  { 6: 'AL 31 DE DICIEMBRE DEL 2026', 21: 'CÉDULA NÚMERO:', 24: 'XXXX-000000-AA0' },
  null,
  null,
];

/** Footer with the generation date as `DD/MM/YYYY`. */
const footer = (generatedOn: string): readonly SheetRow[] => [
  null,
  null,
  { 1: 'FECHA DE GENERACIÓN:', 7: generatedOn, 11: 'DISTRIBUIDO VÍA INTERNET', 25: 'PRIMA TOTAL:' },
  { 25: 'PRIMA NETA:' },
];

/** Generation date of the committed fixtures and of sheets built without one. */
const DEFAULT_GENERATED_ON = '10/12/2026';

/** Puts `values` at the given columns of one row (empty text leaves the cell out). */
export function place(columns: readonly number[], values: readonly string[]): SheetRow {
  const row: Record<number, string> = {};
  columns.forEach((col, i) => {
    const value = values[i] ?? '';
    if (value !== '') row[col] = value;
  });
  return row;
}

function toBytes(rows: readonly SheetRow[]): Uint8Array {
  const aoa = rows.map((row) => {
    const cells: string[] = [];
    for (const [col, text] of Object.entries(row ?? {})) cells[Number(col)] = text;
    return cells;
  });
  const workbook = utils.book_new();
  utils.book_append_sheet(workbook, utils.aoa_to_sheet(aoa), 'Reporte');
  for (const name of ['Hoja2', 'Hoja3']) utils.book_append_sheet(workbook, utils.aoa_to_sheet([]), name);
  const bytes: unknown = write(workbook, { type: 'buffer', bookType: 'biff8' });
  if (!(bytes instanceof Uint8Array)) throw new Error('xlsx did not return bytes');
  return bytes;
}

/** Preamble + header lines + data rows + footer, as the bytes of a BIFF8 `.xls`. */
export function buildSheet(
  header: readonly SheetRow[],
  data: readonly SheetRow[],
  generatedOn: string = DEFAULT_GENERATED_ON,
): Uint8Array {
  return toBytes([...PREAMBLE, ...header, ...data, ...footer(generatedOn)]);
}
