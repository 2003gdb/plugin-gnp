// Quálitas Reportes › Pólizas pagadas (`.xls`). F.PAGO is the payment date; there is no
// payment channel. The same receipt can be listed twice (exact duplicate rows are dropped).
import type { ReportSpec } from '../../../spec.ts';
import { readQualitasAsOf } from '../status.ts';
import { END_MARKERS, field } from './fields.ts';
import { parseQualitasReceipts } from './receipts.ts';

export const qualitasPaidReport: ReportSpec = {
  kind: 'paid_receipts',
  sourceReport: 'qualitas_pagadas',
  title: 'Pólizas pagadas',
  screen: 'Reportes › Pólizas pagadas',
  recommended: true,
  files: ['xls'],
  fields: [
    field('lineOfBusiness', 'RAMO'),
    field('policyNumber', 'POLIZA'),
    field('endorsement', 'ENDOSO ORIGINAL'),
    field('folio', 'NUMERO RECIBO'),
    field('currencyCode', 'MONEDA'),
    field('paymentDate', 'F.PAGO'),
    field('serie', 'SERIE'),
    field('netPremium', 'PRIMA NETA'),
    field('totalPremium', 'PRIMA TOTAL'),
    field('clientName', 'ASEGURADO'),
  ],
  sheet: {
    headerStart: 'RAMO',
    endMarkers: END_MARKERS,
    readAsOf: readQualitasAsOf,
    dataColumns: [3, 5, 7, 9, 11, 13, 15, 17, 19, 21],
  },
  parse: (input) => parseQualitasReceipts('paid_receipts', input),
};
