import { describe, expect, it } from 'vitest';
import { choiceLabel, withCommonOptions } from './common-options';

describe('withCommonOptions', () => {
  it('puts the most common answer first', () => {
    expect(withCommonOptions('nationality', undefined)?.[0]).toBe('Mexicana');
    expect(withCommonOptions('state', [])?.[0]).toBe('Ciudad de México');
  });

  it('adds what the agent already wrote after the common ones, without repeats', () => {
    const list = withCommonOptions('occupation', ['empleado', 'Taxista']) ?? [];
    expect(list[0]).toBe('Empleado');
    expect(list).toContain('Taxista');
    expect(list.filter((option) => option.toLowerCase() === 'empleado')).toHaveLength(1);
  });

  it('leaves other fields as they were', () => {
    expect(withCommonOptions('business', undefined)).toBeUndefined();
    expect(withCommonOptions('business', [])).toBeUndefined();
    expect(withCommonOptions('business', ['Tienda'])).toEqual(['Tienda']);
  });
});

describe('countries', () => {
  it('lists many countries, the common ones first, with flags in the drop-down', () => {
    const list = withCommonOptions('birth_country', undefined) ?? [];
    expect(list.slice(0, 3)).toEqual(['México', 'Estados Unidos', 'Canadá']);
    expect(list.length).toBeGreaterThan(150);
    expect(choiceLabel('birth_country', 'México')).toBe('🇲🇽  México');
    expect(choiceLabel('nationality', 'Mexicana')).toBe('🇲🇽  Mexicana');
    expect(choiceLabel('state', 'Jalisco')).toBe('Jalisco');
  });
});
