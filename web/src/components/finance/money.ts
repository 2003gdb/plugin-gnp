// Pesos and month names for Finanzas, in Mexican Spanish.
const pesos = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  maximumFractionDigits: 0,
});

export const formatPesos = (amount: number): string => pesos.format(Math.round(amount));

const monthDate = (month: string): Date => new Date(`${month}-15T12:00:00Z`);

/** 'diciembre 2026' */
export const monthLabel = (month: string): string =>
  monthDate(month).toLocaleDateString('es-MX', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** 'dic' */
export const monthShort = (month: string): string =>
  monthDate(month)
    .toLocaleDateString('es-MX', { month: 'short', timeZone: 'UTC' })
    .replace('.', '');

export const plural = (n: number, one: string, many: string): string =>
  `${String(n)} ${n === 1 ? one : many}`;
