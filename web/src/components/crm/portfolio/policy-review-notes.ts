import { K } from '@/lib/excel-import/checks';
import { normKey } from '@/lib/excel-import/sheet';

const CANCELLATION_NOTE = 'tiene nota de cancelación u orden de trabajo';

const FIELD_BY_HEADER = new Map([
  ['RAMO', 'line'],
  [K.poliza, 'policy_number'],
  [K.numeroPoliza, 'policy_number'],
  ['POLIZA ANTERIOR', 'previous_policy_number'],
  ['FECHA DE EMISION', 'issued_on'],
  [K.inicio, 'start_on'],
  [K.fin, 'end_on'],
  ['NUEVA RENOVACION', 'new_or_renewal'],
  [K.producto, 'product'],
  [K.paquete, 'package'],
  [K.formaPago, 'payment_frequency'],
  ['NO. PAGOS', 'payments_count'],
  [K.neta, 'net_premium'],
  [K.gastos, 'policy_fee'],
  [K.recargo, 'installment_surcharge'],
  [K.iva, 'tax'],
  [K.total, 'total_premium'],
  [K.comision, 'commission'],
  ['PAGO DE COMISION', 'commission_paid'],
  ['ESTATUS DEL PAGO', 'payment_status'],
  ['FECHA DE PAGO', 'payment_date'],
  [K.otCanc, 'cancellation'],
  [K.fechaCanc, 'cancellation'],
  ['OBSERVACIONES', 'observations'],
]);

function reviewField(note: string): string {
  if (note.startsWith('la comisión no usa')) return 'commission';
  if (note.startsWith('"NÚMERO DE PÓLIZA"') || note === 'fila sin número de póliza')
    return 'policy_number';
  if (note.startsWith('la prima no suma')) return 'total_premium';
  if (note.startsWith('el fin de vigencia')) return 'end_on';
  if (note.startsWith('dos formas de pago')) return 'payment_frequency';
  const header = note.split(': no se pudo leer,', 1)[0] ?? '';
  return FIELD_BY_HEADER.get(normKey(header)) ?? 'import';
}

export function policyReviewNotes(
  reviewNotes: readonly string[],
  cancelled: boolean,
): Map<string, string[]> {
  const notes = new Map<string, string[]>();
  const add = (field: string, text: string): void => {
    const group = notes.get(field) ?? [];
    group.push(text);
    notes.set(field, group);
  };

  for (const note of new Set(reviewNotes)) {
    if (note === CANCELLATION_NOTE) continue;
    const field = reviewField(note);
    if (field !== 'cancellation') add(cancelled ? 'import' : field, note);
  }
  return notes;
}
