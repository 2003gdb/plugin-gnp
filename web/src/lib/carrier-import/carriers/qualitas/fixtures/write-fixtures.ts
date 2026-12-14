// Regenerates the committed `.xls` fixtures: node --experimental-strip-types write-fixtures.ts
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  CANCELLED_ROWS, ISSUED_ROWS, NOT_RENEWED_ROWS, PAID_ROWS, PENDING_ROWS, RENEWED_ROWS, UPCOMING_RECORDS,
} from './data.ts';
import {
  cancelledSheet, issuedSheet, notRenewedSheet, paidSheet, pendingSheet, renewedSheet, upcomingSheet,
} from './layouts.ts';

const dir = (name: string): string => fileURLToPath(new URL(name, import.meta.url));
// The paid report lists one receipt twice (exact duplicate row), like the real export.
const paid = [...PAID_ROWS, PAID_ROWS[0] ?? []];

writeFileSync(dir('por-cobrar.xls'), pendingSheet(PENDING_ROWS));
writeFileSync(dir('pagadas.xls'), paidSheet(paid));
writeFileSync(dir('canceladas.xls'), cancelledSheet(CANCELLED_ROWS));
writeFileSync(dir('por-vencer.xls'), upcomingSheet(UPCOMING_RECORDS));
writeFileSync(dir('renovadas.xls'), renewedSheet(RENEWED_ROWS));
writeFileSync(dir('no-renovadas.xls'), notRenewedSheet(NOT_RENEWED_ROWS));
writeFileSync(dir('emitidas.xls'), issuedSheet(ISSUED_ROWS));
