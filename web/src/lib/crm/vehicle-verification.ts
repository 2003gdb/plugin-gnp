import { addCalendarDays } from './carrier-calendar';
import { realPlateKey } from './vehicle-status';

export interface EstimatedVerification {
  readonly id: string;
  readonly contactId: string | null;
  readonly title: string;
  readonly vehicle: string;
  readonly period: string;
}

const months = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
] as const;

const supportedStates = new Set([
  'CIUDAD DE MEXICO',
  'DISTRITO FEDERAL',
  'CDMX',
  'DF',
  'ESTADO DE MEXICO',
  'EDO MEX',
  'EDOMEX',
  'EDO DE MEXICO',
]);

// Ordinary two-month periods by the last numeric digit, indexed from January.
const firstMonthByDigit = [4, 3, 3, 2, 2, 0, 0, 1, 1, 4] as const;

export function estimatedVerificationPeriod(
  month: string,
  plates: string | null,
  circulationState: string | null,
): { label: string; reminderOn: string } | null {
  const state = circulationState
    ?.normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toUpperCase()
    .replace(/[^A-Z ]/g, '')
    .trim()
    .replace(/\s+/g, ' ');
  if (state === undefined || !supportedStates.has(state)) return null;

  const plate = realPlateKey(plates);
  const lastDigit = plate?.match(/\d(?=\D*$)/)?.[0];
  if (lastDigit === undefined || plate === null || !/[A-Z]/.test(plate)) return null;

  const visibleMonth = Number(month.slice(5, 7)) - 1;
  const firstMonth = firstMonthByDigit[Number(lastDigit)];
  if (firstMonth === undefined) return null;
  const start = firstMonth + (visibleMonth >= 6 ? 6 : 0);
  if (visibleMonth !== start && visibleMonth !== start + 1) return null;
  const year = Number(month.slice(0, 4));
  const end = new Date(Date.UTC(year, start + 2, 0)).toISOString().slice(0, 10);
  return {
    label: months.slice(start, start + 2).join('–'),
    reminderOn: addCalendarDays(end, -15),
  };
}
