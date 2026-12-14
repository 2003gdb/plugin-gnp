// Quálitas Administración › Pólizas por cobrar (`.xls`). The header names are misleading:
// FIN.VIGENCIA is the receipt due date and VENCIMIENTO is the due date plus the grace period.
import type { ReportSpec } from '../../../spec.ts';
import { readQualitasAsOf } from '../status.ts';
import { END_MARKERS, field } from './fields.ts';
import { parseQualitasReceipts } from './receipts.ts';

export const qualitasPendingReport: ReportSpec = {
  kind: 'pending_receipts',
  sourceReport: 'qualitas_por_cobrar',
  title: 'Pólizas por cobrar',
  screen: 'Administración › Pólizas por cobrar',
  recommended: true,
  files: ['xls'],
  fields: [
    field('lineOfBusiness', 'RAMO'),
    field('policyNumber', 'NO. POLIZA'),
    field('endorsement', 'ENDOSO'),
    field('folio', 'CTRL. NUM'),
    field('serie', 'SERIE'),
    field('dueDate', 'FIN.VIGENCIA'),
    field('graceEnd', 'VENCIMIENTO'),
    field('payment', 'PAGO'),
    field('clientCode', 'NO. ASEGURADO'),
    field('clientName', 'ASEGURADO'),
    field('phone', 'TELEFONO'),
    field('currencyCode', 'MONEDA'),
    field('amount', 'IMPORTE'),
  ],
  sheet: {
    headerStart: 'RAMO',
    endMarkers: END_MARKERS,
    readAsOf: readQualitasAsOf,
    dataColumns: [1, 3, 5, 8, 10, 12, 14, 16, 19, 23, 26, 29, 30],
  },
  parse: (input) => parseQualitasReceipts('pending_receipts', input),
};
