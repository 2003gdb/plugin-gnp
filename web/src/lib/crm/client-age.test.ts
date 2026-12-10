import { describe, expect, it } from 'vitest';
import { clientAge } from './client-age';

describe('clientAge', () => {
  it('counts years from the birth date, the day of the birthday included', () => {
    expect(clientAge({ birth_date: '1990-12-10', age: null }, '2026-12-10')).toBe(36);
    expect(clientAge({ birth_date: '1990-12-11', age: null }, '2026-12-10')).toBe(35);
  });

  it('falls back to the age César wrote when there is no birth date', () => {
    expect(clientAge({ birth_date: null, age: 41 }, '2026-12-10')).toBe(41);
    expect(clientAge({ birth_date: null, age: null }, '2026-12-10')).toBeNull();
  });
});
