// GNP Cobranza › Pólizas pagadas (CSV).
import { looksLikeDate } from '../../../core/values.ts';
import type { ReportSpec } from '../../../spec.ts';
import { parseGnpReceipts } from './receipts.ts';
import { RECEIPT_MIDDLE_FIELDS, RECEIPT_PREFIX_FIELDS, RECEIPT_TYPE_FIELD } from './receipt-fields.ts';

export const gnpPaidReport: ReportSpec = {
  kind: 'paid_receipts',
  sourceReport: 'gnp_pagadas',
  title: 'Pólizas pagadas',
  screen: 'Cobranza › Pólizas pagadas',
  recommended: true,
  files: ['csv'],
  fields: [
    ...RECEIPT_PREFIX_FIELDS,
    {
      canonicalField: 'paymentDate',
      exactHeader: 'FECHA DE PAGO',
      aliases: ['FECHA PAGO', 'F. PAGO', 'PAGADO EL'],
      critical: true,
      matches: looksLikeDate,
    },
    ...RECEIPT_MIDDLE_FIELDS,
    RECEIPT_TYPE_FIELD,
  ],
  parse: (input) => parseGnpReceipts('paid_receipts', input),
};
