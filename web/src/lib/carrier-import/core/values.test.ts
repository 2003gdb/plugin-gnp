import { describe, expect, it } from 'vitest';
import {
  calendarDaysBetween,
  nameTokenSetKey,
  normalizeChannel,
  normalizeHeaderKey,
  normalizeLine,
  normalizeNameKey,
  normalizeStatusText,
  parseCalendarDate,
  parseMoneyCentavos,
} from './values.ts';

describe('parseCalendarDate', () => {
  it('parses GNP DD - MM - YYYY with optional spaces, DD/MM/YYYY, and ISO YYYY-MM-DD', () => {
    expect(parseCalendarDate('05 - 03 - 2026')).toEqual({ ok: true, value: '2026-03-05' });
    expect(parseCalendarDate('5-3-2026')).toEqual({ ok: true, value: '2026-03-05' });
    expect(parseCalendarDate('31/12/2026')).toEqual({ ok: true, value: '2026-12-31' });
    expect(parseCalendarDate('2024-02-29')).toEqual({ ok: true, value: '2024-02-29' });
  });

  it('rejects empty strings and impossible calendar dates', () => {
    expect(parseCalendarDate('   ')).toEqual({ ok: false, code: 'empty' });
    expect(parseCalendarDate('2026-02-30')).toEqual({ ok: false, code: 'invalid_date' });
    expect(parseCalendarDate('2025-02-29')).toEqual({ ok: false, code: 'invalid_date' });
    expect(parseCalendarDate('32/01/2026')).toEqual({ ok: false, code: 'invalid_date' });
    expect(parseCalendarDate('15 - 13 - 2026')).toEqual({ ok: false, code: 'invalid_date' });
    expect(parseCalendarDate('not-a-date')).toEqual({ ok: false, code: 'invalid_date' });
  });

  it('computes exact calendar day differences', () => {
    expect(calendarDaysBetween('2026-03-01', '2026-03-01')).toBe(0);
    expect(calendarDaysBetween('2026-03-01', '2026-03-02')).toBe(1);
    expect(calendarDaysBetween('2026-01-01', '2027-01-01')).toBe(365);
  });
});

describe('parseMoneyCentavos', () => {
  it('parses formatted MXN/USD amounts, negative refunds, and bare decimals with exact integer centavos', () => {
    expect(parseMoneyCentavos('$1,234.56 MXN')).toEqual({
      ok: true,
      value: { centavos: 123456, currency: 'MXN' },
    });
    expect(parseMoneyCentavos('-$450.25 MXN')).toEqual({
      ok: true,
      value: { centavos: -45025, currency: 'MXN' },
    });
    expect(parseMoneyCentavos('$-450.25 MXN')).toEqual({
      ok: true,
      value: { centavos: -45025, currency: 'MXN' },
    });
    expect(parseMoneyCentavos('1234.56')).toEqual({
      ok: true,
      value: { centavos: 123456, currency: 'MXN' },
    });
    expect(parseMoneyCentavos('19.99 USD')).toEqual({
      ok: true,
      value: { centavos: 1999, currency: 'USD' },
    });
    expect(parseMoneyCentavos('$1,200.5 MXN')).toEqual({
      ok: true,
      value: { centavos: 120050, currency: 'MXN' },
    });
    expect(parseMoneyCentavos('-0.00')).toEqual({
      ok: true,
      value: { centavos: 0, currency: 'MXN' },
    });
    // Avoids IEEE-754 precision trap (e.g. 19.99 * 100 === 1998.9999999999998 in float).
    expect(parseMoneyCentavos('19.99')).toEqual({
      ok: true,
      value: { centavos: 1999, currency: 'MXN' },
    });
  });

  it('rejects empty, malformed, or sub-centavo precision values', () => {
    expect(parseMoneyCentavos('')).toEqual({ ok: false, code: 'empty' });
    expect(parseMoneyCentavos('$12.345 MXN')).toEqual({ ok: false, code: 'invalid_money' });
    expect(parseMoneyCentavos('ABC')).toEqual({ ok: false, code: 'invalid_money' });
    expect(parseMoneyCentavos('$12,34.56 MXN')).toEqual({ ok: false, code: 'invalid_money' });
  });
});

describe('label, status, and name normalizers', () => {
  it('maps carrier lines and channels', () => {
    expect(normalizeLine('Autos')).toBe('autos');
    expect(normalizeLine('Vida')).toBe('vida');
    expect(normalizeLine('GMM')).toBe('gastos_medicos');
    expect(normalizeLine('Gastos Médicos')).toBe('gastos_medicos');
    expect(normalizeLine('Daños')).toBe('danos');
    expect(normalizeLine('Hogar')).toBe('hogar');
    expect(normalizeLine('Fianzas')).toBe('otro');

    expect(normalizeChannel('Banco')).toBe('bank_debit');
    expect(normalizeChannel('Intermediario')).toBe('agent_collection');
    expect(normalizeChannel('Agente')).toBe('agent_collection');
    expect(normalizeChannel('Otro')).toBe('unknown');
  });

  it('cleans GNP status labels and normalizes names and token sets', () => {
    expect(normalizeStatusText('Pendiente   exigible  () ')).toBe('Pendiente exigible');
    expect(normalizeStatusText('Rechazo  Definitivo ()')).toBe('Rechazo Definitivo');
    expect(normalizeHeaderKey('  No. de Póliza  ')).toBe('NO. DE POLIZA');
    expect(normalizeNameKey('  José   María  Peña  ')).toBe('JOSE MARIA PENA');
    expect(nameTokenSetKey('Pérez López, Ana María')).toBe(
      nameTokenSetKey('ANA MARIA LOPEZ PEREZ'),
    );
  });
});
