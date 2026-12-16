// GNP Cobranza › Pólizas pendientes (CSV).
import type { ReportSpec } from '../../../spec.ts';
import { gnpCsvExportDay } from '../export-date.ts';
import { parseGnpReceipts } from './receipts.ts';
import {
  RECEIPT_MIDDLE_FIELDS,
  RECEIPT_PREFIX_FIELDS,
  RECEIPT_TYPE_FIELD,
} from './receipt-fields.ts';

export const gnpPendingReport: ReportSpec = {
  kind: 'pending_receipts',
  sourceReport: 'gnp_pendientes',
  title: 'Pólizas pendientes',
  screen: 'Cobranza › Pólizas pendientes',
  recommended: true,
  files: ['csv'],
  readExportAsOf: ({ fileName }) => gnpCsvExportDay(fileName),
  fields: [
    ...RECEIPT_PREFIX_FIELDS,
    {
      canonicalField: 'rawStatus',
      exactHeader: 'ESTATUS DEL RECIBO',
      aliases: ['ESTATUS RECIBO', 'ESTATUS', 'ESTADO DEL RECIBO', 'ESTADO'],
      critical: true,
    },
    ...RECEIPT_MIDDLE_FIELDS,
    RECEIPT_TYPE_FIELD,
  ],
  parse: (input) => parseGnpReceipts('pending_receipts', input),
};
