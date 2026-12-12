import { describe, expect, it } from 'vitest';
import { insurerBrand, insurerInitial } from './insurer-brand';

describe('insurerBrand', () => {
  it.each([
    ['GNP', '/insurers/gnp.svg'],
    ['GNP Seguros', '/insurers/gnp.svg'],
    ['Grupo Nacional Provincial', '/insurers/gnp.svg'],
    ['Quálitas', '/insurers/qualitas.png'],
    ['QUALITAS COMPAÑIA DE SEGUROS', '/insurers/qualitas.png'],
    ['La Latino Seguros', '/insurers/latino.png'],
    ['Latino', '/insurers/latino.png'],
  ])('matches %s', (name, logo) => {
    expect(insurerBrand(name)?.logo).toBe(logo);
  });

  it('has no logo for other insurers', () => {
    expect(insurerBrand('ANA Seguros')).toBeNull();
    expect(insurerBrand('BBVA Seguros')).toBeNull();
    expect(insurerBrand('')).toBeNull();
  });

  it('does not take GNP from inside another word', () => {
    expect(insurerBrand('XGNPY')).toBeNull();
  });
});

describe('insurerInitial', () => {
  it('uses the first letter without accents', () => {
    expect(insurerInitial('ANA Seguros')).toBe('A');
    expect(insurerInitial(' Óptima')).toBe('O');
    expect(insurerInitial('')).toBe('?');
  });
});
