// Facts read from one Excel row. Deductions live in deduce.ts; rowNotes() is for operator CLI summaries only.
import { normKey, type SourceRow } from './sheet.ts';

export const K = {
  nombre: 'NOMBRE TIT',
  paterno: 'PATERNO TIT',
  materno: 'MATERNO TIT',
  nombreCompleto: 'NOMBRE COMPLETO DEL ASEGURADO',
  rfc: 'R.F.C. TIT',
  tel: 'TEL.',
  poliza: 'POLIZA ACTUAL',
  inicio: 'FECHA DE INICIO',
  fin: 'FECHA DE FINAL',
  paquete: 'PAQUETE',
  producto: 'PRODUCTO',
  serie: 'SERIE',
  placas: 'PLACAS',
  otCanc: 'O.T. DE CANC.',
  fechaCanc: 'FECHA DE CANC.',
  neta: 'PRIMA NETA',
  gastos: 'GASTOS',
  recargo: 'REC. POR PAGO FRACC.',
  iva: 'I.V.A.',
  total: 'PRIMA TOTAL',
  comision: 'COMISION',
  numeroPoliza: 'NUMERO DE POLIZA',
  formaPago: 'FORMA DE PAGO',
} as const;

export function get(row: SourceRow, key: string): string {
  return row.cells.find((c) => c.key === key)?.value ?? '';
}

function cellOf(row: SourceRow, key: string): SourceRow['cells'][number] | undefined {
  return row.cells.find((c) => c.key === key);
}

const RFC = /^[A-ZÑ&]{3,4}(\d{6})[A-Z0-9]{3}$/u;
/** Letters and birth date only: the RFC is missing its 3-character homoclave. */
const RFC_BASE = /^[A-ZÑ&]{3,4}(\d{6})$/u;

function validYymmdd(digits: string): boolean {
  const mm = Number(digits.slice(2, 4));
  const dd = Number(digits.slice(4, 6));
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return false;
  // Use leap year 2000 so Feb 29 stays accepted for leap-year births.
  const iso = `2000-${digits.slice(2, 4)}-${digits.slice(4, 6)}`;
  const t = Date.parse(`${iso}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === iso;
}

export function validRfc(rfc: string): boolean {
  const m = RFC.exec(rfc);
  return m !== null && validYymmdd(m[1] ?? '');
}

export function validRfcBase(rfc: string): boolean {
  const m = RFC_BASE.exec(rfc);
  return m !== null && validYymmdd(m[1] ?? '');
}

export function validRfcOrBase(rfc: string): boolean {
  return validRfc(rfc) || validRfcBase(rfc);
}

/** First clean policy number between POLIZA ACTUAL and NUMERO DE POLIZA, rejecting JSON or placeholders. */
const POLICY_PLACEHOLDERS = new Set([
  'PENDIENTE',
  'NUEVA',
  'RENOVACION',
  'NA',
  'N/A',
  'S/N',
  'SN',
  'SIN POLIZA',
]);
export function cleanPolicyNumber(raw: string): string | null {
  const v = raw.trim();
  if (v === '' || v.startsWith('{') || POLICY_PLACEHOLDERS.has(normKey(v))) return null;
  return v.length <= 60 ? v : null;
}

export function policyNumberOf(row: SourceRow): string | null {
  return cleanPolicyNumber(get(row, K.poliza)) ?? cleanPolicyNumber(get(row, K.numeroPoliza));
}

const CANCEL_TEXT_RE = /\b(CANCELAD[AO]|CANCELACION|CANCELAR|BAJA|NTU|ANULAD[AO])\b/u;

export function isCancellationText(raw: string): boolean {
  const key = normKey(raw);
  return key !== '' && CANCEL_TEXT_RE.test(key);
}

export function phone10(row: SourceRow): string | null {
  const digits = get(row, K.tel).replace(/\D/gu, '');
  return digits.length === 10 ? digits : null;
}

export function fullName(row: SourceRow): string {
  const parts = [get(row, K.nombre), get(row, K.paterno), get(row, K.materno)].filter(
    (p) => p !== '',
  );
  return parts.length > 0 ? parts.join(' ') : get(row, K.nombreCompleto);
}

export function isDate(v: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/u.test(v);
}

export function cancelled(row: SourceRow): boolean {
  const ot = get(row, K.otCanc);
  const fc = get(row, K.fechaCanc);
  return isCancellationText(ot) || isCancellationText(fc) || isDate(fc);
}

function money(row: SourceRow, key: string): number | null {
  const v = Number(get(row, key));
  return get(row, key) !== '' && Number.isFinite(v) ? v : null;
}

/** Column letter of a header in this row, to read which cell a formula points to. */
function letter(row: SourceRow, key: string): string | null {
  return cellOf(row, key)?.col ?? null;
}

function refers(formula: string, col: string): boolean {
  return new RegExp(`(^|[^A-Z])\\$?${col}\\$?\\d`, 'u').test(formula);
}

function formulaNotes(row: SourceRow): string[] {
  const notes: string[] = [];
  const com = cellOf(row, K.comision);
  const netaCol = letter(row, K.neta);
  if (com?.formula != null && netaCol !== null && !refers(com.formula, netaCol)) {
    const neta = money(row, K.neta);
    const hint = neta === null ? '' : `; con prima neta × 10% sería $${(neta * 0.1).toFixed(2)}`;
    notes.push(`la comisión no usa la prima neta (fórmula ${com.formula})${hint}`);
  }
  const num = cellOf(row, K.numeroPoliza);
  const polCol = letter(row, K.poliza);
  if (num?.formula != null && polCol !== null && !refers(num.formula, polCol)) {
    notes.push(`"NÚMERO DE PÓLIZA" no copia la póliza actual (fórmula ${num.formula})`);
  }
  return notes;
}

function premiumNote(row: SourceRow): string[] {
  const parts = [K.neta, K.gastos, K.recargo, K.iva].map((k) => money(row, k));
  const total = money(row, K.total);
  if (total === null || parts.some((p) => p === null)) return [];
  const sum = parts.reduce<number>((a, b) => a + (b ?? 0), 0);
  return Math.abs(sum - total) > 1
    ? [`la prima no suma: partes $${sum.toFixed(2)} vs total $${total.toFixed(2)}`]
    : [];
}

function identityNotes(row: SourceRow): string[] {
  const notes: string[] = [];
  const pagos = row.cells.filter((c) => c.key.startsWith(K.formaPago)).map((c) => c.value);
  if (new Set(pagos).size > 1) notes.push(`dos formas de pago distintas: ${pagos.join(' / ')}`);
  const rfc = get(row, K.rfc).replace(/[\s-]/gu, '').toUpperCase();
  if (rfc !== '' && !validRfc(rfc))
    notes.push(RFC_BASE.test(rfc) ? 'RFC sin homoclave' : 'RFC con formato no estándar');
  if (fullName(row) === '') notes.push('fila sin nombre del titular');
  return notes;
}

/** Notes for one row; each is prefixed with its sheet and row by the caller. */
export function rowNotes(row: SourceRow): string[] {
  const notes = [...formulaNotes(row), ...premiumNote(row)];
  if (cancelled(row)) notes.push('tiene nota de cancelación u orden de trabajo');
  const ini = get(row, K.inicio);
  const fin = get(row, K.fin);
  if (isDate(ini) && isDate(fin) && fin <= ini)
    notes.push('el fin de vigencia no es posterior al inicio');
  notes.push(...identityNotes(row));
  if (policyNumberOf(row) === null) notes.push('fila sin número de póliza');
  if (
    row.cells.some(
      (c) => c.value.includes('[tarjeta eliminada]') || c.value.includes('[CVV eliminado]'),
    )
  ) {
    notes.push('se eliminó un dato de tarjeta de una nota');
  }
  return notes;
}
