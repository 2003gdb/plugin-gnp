// GNP Cobranza › Pólizas canceladas (CSV, one row per receipt).
import { looksLikeDate } from '../../../core/values.ts';
import type { ReportSpec } from '../../../spec.ts';
import { parseGnpReceipts } from './receipts.ts';
import { RECEIPT_MIDDLE_FIELDS, RECEIPT_PREFIX_FIELDS } from './receipt-fields.ts';

export const gnpCancelledReport: ReportSpec = {
  kind: 'cancelled_receipts',
  sourceReport: 'gnp_canceladas',
  title: 'Pólizas canceladas',
  screen: 'Cobranza › Pólizas canceladas',
  recommended: true,
  files: ['csv'],
  fields: [
    ...RECEIPT_PREFIX_FIELDS,
    {
      canonicalField: 'cancellationDate',
      exactHeader: 'FECHA DE CANCELACION',
      aliases: ['FECHA CANCELACION', 'F. CANCELACION', 'CANCELADO EL'],
      critical: true,
      matches: looksLikeDate,
    },
    ...RECEIPT_MIDDLE_FIELDS,
  ],
  parse: (input) => parseGnpReceipts('cancelled_receipts', input),
};
