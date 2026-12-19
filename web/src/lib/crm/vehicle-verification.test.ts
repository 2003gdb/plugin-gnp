import { describe, expect, it } from 'vitest';
import { estimatedVerificationPeriod } from './vehicle-verification';

describe('estimated vehicle verification periods', () => {
  it.each([
    ['5', ['01', 'enero–febrero'], ['07', 'julio–agosto']],
    ['8', ['02', 'febrero–marzo'], ['08', 'agosto–septiembre']],
    ['3', ['03', 'marzo–abril'], ['09', 'septiembre–octubre']],
    ['2', ['04', 'abril–mayo'], ['10', 'octubre–noviembre']],
    ['0', ['05', 'mayo–junio'], ['11', 'noviembre–diciembre']],
  ] as const)('maps digit %s in both semesters', (digit, [first, period1], [second, period2]) => {
    expect(
      estimatedVerificationPeriod(`2026-${first}`, `A-12${digit}-BC`, 'Distrito Federal')?.label,
    ).toBe(period1);
    expect(
      estimatedVerificationPeriod(`2026-${second}`, `ABC-12${digit}`, 'Edo. Méx.')?.label,
    ).toBe(period2);
  });

  it('includes the full two-month period across the current and following year', () => {
    expect(estimatedVerificationPeriod('2026-12', 'ABC-120', 'CDMX')).toEqual({
      label: 'noviembre–diciembre',
      reminderOn: '2026-12-16',
    });
    const february = { label: 'enero–febrero', reminderOn: '2027-02-13' };
    expect(estimatedVerificationPeriod('2027-01', 'ABC-125', 'CDMX')).toEqual(february);
    expect(estimatedVerificationPeriod('2027-02', 'ABC-125', 'CDMX')).toEqual(february);
    expect(estimatedVerificationPeriod('2027-03', 'ABC-125', 'CDMX')).toBeNull();
  });

  it('uses 15 calendar days and handles 30-day months and leap years', () => {
    expect(estimatedVerificationPeriod('2026-04', 'ABC-123', 'CDMX')?.reminderOn).toBe(
      '2026-04-15',
    );
    expect(estimatedVerificationPeriod('2028-02', 'ABC-125', 'CDMX')?.reminderOn).toBe(
      '2028-02-14',
    );
  });

  it('requires a plausible plate and a supported, unambiguous state', () => {
    expect(estimatedVerificationPeriod('2026-12', 'ABC-120', 'México')).toBeNull();
    expect(estimatedVerificationPeriod('2026-12', 'ABC-120', 'Puebla')).toBeNull();
    expect(estimatedVerificationPeriod('2026-12', 'EN TRÁMITE', 'CDMX')).toBeNull();
    expect(estimatedVerificationPeriod('2026-12', '000000', 'CDMX')).toBeNull();
  });
});
