// Quálitas carrier spec: seven `.xls` reports from the Portal Agentes 360.
import type { CarrierSpec } from '../../spec.ts';
import { qualitasCancelledReport } from './reports/cancelled.ts';
import { qualitasIssuedReport } from './reports/issued.ts';
import { qualitasNotRenewedReport } from './reports/not-renewed.ts';
import { qualitasPaidReport } from './reports/paid.ts';
import { qualitasPendingReport } from './reports/pending.ts';
import { qualitasRenewedReport } from './reports/renewed.ts';
import { qualitasUpcomingReport } from './reports/upcoming.ts';

export const qualitasCarrier: CarrierSpec = {
  id: 'qualitas',
  label: 'Quálitas',
  aliases: ['Qualitas', 'QUALITAS', 'Quálitas Compañía de Seguros'],
  reportsChannel: false,
  reports: [
    qualitasPendingReport,
    qualitasPaidReport,
    qualitasCancelledReport,
    qualitasUpcomingReport,
    qualitasRenewedReport,
    qualitasNotRenewedReport,
    qualitasIssuedReport,
  ],
};
