// The seven supported Quálitas layouts: header lines and the columns each value sits in.
import { buildSheet, place, type SheetRow } from './sheets.ts';

export const PENDING_COLS = [1, 3, 5, 8, 10, 12, 14, 16, 19, 23, 26, 29, 30] as const;
export const PAID_COLS = [3, 5, 7, 9, 11, 13, 15, 17, 19, 21] as const;
export const CANCELLED_COLS = [1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 25, 26] as const;
export const ISSUED_COLS = [1, 3, 7, 9, 11, 13, 15, 17, 19, 21] as const;
export const RENEWAL_COLS = [3, 5, 7, 9, 11, 13, 15] as const;
const UPCOMING_A = [1, 3, 5, 7, 11, 15, 17, 19] as const;
const UPCOMING_B = [7, 15, 17] as const;

/** Header lines are blank-separated from the data, like the real exports. */
const BLANK: SheetRow = null;

export function pendingSheet(
  rows: readonly (readonly string[])[],
  generatedOn?: string,
): Uint8Array {
  const header: SheetRow = {
    1: 'RAMO', 3: 'No. PÓLIZA', 5: 'ENDOSO', 8: 'CTRL. NUM', 10: 'SERIE', 12: 'FIN.VIGENCIA',
    14: 'VENCIMIENTO', 16: 'PAGO', 20: 'No. ASEGURADO', 23: 'ASEGURADO', 26: 'TELÉFONO',
    29: 'MONEDA', 32: 'IMPORTE',
  };
  return buildSheet([header, BLANK], rows.map((r) => place(PENDING_COLS, r)), generatedOn);
}

export function paidSheet(rows: readonly (readonly string[])[]): Uint8Array {
  const top: SheetRow = {
    3: 'RAMO', 5: 'PÓLIZA', 7: 'ENDOSO', 9: 'NUMERO', 11: 'MONEDA', 13: 'F.PAGO', 17: 'PRIMA',
    19: 'PRIMA', 22: 'ASEGURADO',
  };
  const second: SheetRow = { 7: 'ORIGINAL', 9: 'RECIBO', 15: 'SERIE', 17: 'NETA', 19: 'TOTAL' };
  return buildSheet([top, second, BLANK], rows.map((r) => place(PAID_COLS, r)));
}

export function cancelledSheet(rows: readonly (readonly string[])[]): Uint8Array {
  const top: SheetRow = {
    1: 'DÍA', 3: 'RAMO', 5: 'PÓLIZA', 7: 'ENDOSO', 9: 'ENDOSO', 11: 'MONEDA', 13: 'F. EMISIÓN',
    15: 'FORMA', 17: 'PRIMA', 19: 'PRIMA', 22: 'ASEGURADO', 25: 'CAUSA', 27: 'OBSERVACIONES',
  };
  const second: SheetRow = { 7: 'ORIGINAL', 9: 'MODIF.', 15: 'PAGO', 17: 'NETA', 19: 'TOTAL' };
  return buildSheet([top, second, BLANK], rows.map((r) => place(CANCELLED_COLS, r)));
}

/** Each record is two rows (A: date/key/client/vehicle, B: address/coverage/year) + a blank. */
export function upcomingSheet(
  records: readonly { readonly a: readonly string[]; readonly b: readonly string[] }[],
): Uint8Array {
  const top: SheetRow = { 1: 'POLIZA', 6: 'ASEGURADO', 14: 'VEHICULO' };
  const second: SheetRow = {
    1: 'Vence', 3: 'Número', 5: 'F.Pag', 7: 'Código', 11: 'Nombre', 15: 'Clave',
    17: 'Descripción', 19: 'Num/Stro',
  };
  const third: SheetRow = { 7: 'Domicilio - Teléfono', 15: 'Cober', 17: 'Modelo' };
  const data = records.flatMap((r) => [place(UPCOMING_A, r.a), place(UPCOMING_B, r.b), BLANK]);
  return buildSheet([top, second, third, BLANK], data);
}

export function renewedSheet(rows: readonly (readonly string[])[]): Uint8Array {
  const top: SheetRow = {
    3: 'PÓLIZA ANTERIOR', 5: 'FECHA VENCIMIENTO', 7: 'AUTOMOVIL', 9: 'NOMBRE', 11: 'PLAN',
    13: 'PAGO', 15: 'PÓLIZA RENOVADA',
  };
  const second: SheetRow = { 7: 'MODELO', 9: 'ASEGURADO' };
  return buildSheet([top, second, BLANK], rows.map((r) => place(RENEWAL_COLS, r)));
}

export function notRenewedSheet(rows: readonly (readonly string[])[]): Uint8Array {
  const top: SheetRow = {
    3: 'POLIZA', 5: 'PRIMA TOTAL', 7: 'NOMBRE', 9: 'NUMERO', 11: 'F.VENCIMIENTO', 13: 'MOTIVO',
    15: 'COMPETENCIA',
  };
  const second: SheetRow = { 7: 'ASEGURADO', 9: 'SERIE' };
  return buildSheet([top, second, BLANK], rows.map((r) => place(RENEWAL_COLS, r)));
}

export function issuedSheet(rows: readonly (readonly string[])[]): Uint8Array {
  const header: SheetRow = {
    1: 'Moneda', 3: 'Nombre Asegurado', 7: 'Ramo', 9: 'Póliza', 11: 'Endoso', 13: 'Fecha Emision',
    15: 'Vigencia Desde', 17: 'Prima Total', 19: 'Tipo Operación', 21: 'Usuario',
  };
  return buildSheet([header, BLANK], rows.map((r) => place(ISSUED_COLS, r)));
}
