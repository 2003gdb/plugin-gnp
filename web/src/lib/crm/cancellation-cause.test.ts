import { describe, expect, it } from 'vitest';
import { suggestedCancelCause } from './cancellation-cause';

describe('suggestedCancelCause', () => {
  it('maps the carrier labels to our causes', () => {
    expect(suggestedCancelCause('Cancelada por falta de pago')).toBe('falta_pago');
    expect(suggestedCancelCause('Cancelada por sustitución de póliza')).toBe('sustitucion');
    expect(suggestedCancelCause('Cancelada a solicitud del asegurado')).toBe('a_peticion');
  });

  it('suggests nothing without a known label', () => {
    expect(suggestedCancelCause(null)).toBeNull();
    expect(suggestedCancelCause('Otra causa')).toBeNull();
  });
});
