import { describe, expect, it } from 'vitest';
import { normalizeRenewalStatus } from './status.ts';

describe('normalizeRenewalStatus', () => {
  it('maps GNP renewal status labels', () => {
    expect(normalizeRenewalStatus('RENOVADA')).toBe('renovada');
    expect(normalizeRenewalStatus('SIN RENOVACIÓN ÁGIL')).toBe('sin_renovacion_agil');
    expect(normalizeRenewalStatus('CANCELADA NO RENOVABLE')).toBe('cancelada_no_renovable');
    expect(normalizeRenewalStatus('POR RENOVAR')).toBe('por_renovar');
    expect(normalizeRenewalStatus('PENDIENTE REVISION')).toBe('otro');
  });
});
