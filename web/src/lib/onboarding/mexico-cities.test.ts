import { describe, expect, it } from 'vitest';
import { MEXICO_CITIES, searchCities } from './mexico-cities.ts';

describe('searchCities', () => {
  it('offers the biggest cities before the agent types', () => {
    expect(searchCities('')).toEqual(MEXICO_CITIES.slice(0, 3));
    expect(searchCities('   ', 3)).toEqual(MEXICO_CITIES.slice(0, 3));
  });

  it('ignores accents and case', () => {
    expect(searchCities('merida')).toEqual(['Mérida, Yucatán']);
    expect(searchCities('QUERÉ')[0]).toBe('Querétaro, Querétaro');
  });

  it('puts cities that start with the text before those that contain it', () => {
    const results = searchCities('leon', 10);
    expect(results[0]).toBe('León, Guanajuato');
    expect(results).toContain('Monterrey, Nuevo León');
    expect(results.indexOf('León, Guanajuato')).toBeLessThan(
      results.indexOf('Monterrey, Nuevo León'),
    );
  });

  it('finds a city by its state', () => {
    expect(searchCities('yucat')).toEqual(['Mérida, Yucatán']);
  });

  it('respects the limit and returns nothing for an unknown place', () => {
    expect(searchCities('a', 4)).toHaveLength(4);
    expect(searchCities('zzzz')).toEqual([]);
  });
});

describe('MEXICO_CITIES', () => {
  it('has no repeated city', () => {
    expect(new Set(MEXICO_CITIES).size).toBe(MEXICO_CITIES.length);
  });
});
