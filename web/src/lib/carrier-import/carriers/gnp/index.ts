// GNP carrier spec: Cobranza receipt CSVs plus the Renovaciones Autos workbook.
import type { CarrierSpec } from '../../spec.ts';
import { gnpCancelledReport } from './reports/cancelled.ts';
import { gnpPaidReport } from './reports/paid.ts';
import { gnpPendingReport } from './reports/pending.ts';
import { gnpRenewalsReport } from './reports/renewals.ts';

export const gnpCarrier: CarrierSpec = {
  id: 'gnp',
  label: 'GNP',
  aliases: ['GNP', 'Grupo Nacional Provincial'],
  reportsChannel: true,
  reports: [gnpPendingReport, gnpPaidReport, gnpCancelledReport, gnpRenewalsReport],
};
