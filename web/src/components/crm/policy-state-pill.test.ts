import { describe, expect, it } from 'vitest';
import { policyStateInfo, policyStatePill } from './policy-state-pill';

describe('policyStatePill', () => {
  it('maps carrier-derived policy states consistently for table and client drawer', () => {
    expect(
      policyStatePill({ state: 'por_renovar', urgencyDays: -2, urgencyReason: 'Rechazo' }),
    ).toEqual({ tone: 'red', label: 'Rechazo' });

    expect(
      policyStatePill({ state: 'por_renovar', urgencyDays: 5, urgencyReason: 'Renueva en 5d' }),
    ).toEqual({ tone: 'red', label: 'Renueva en 5d' });

    expect(
      policyStatePill({ state: 'por_renovar', urgencyDays: 20, urgencyReason: 'Renueva en 20d' }),
    ).toEqual({ tone: 'amber', label: 'Renueva en 20d' });

    expect(
      policyStatePill({ state: 'cancelada', urgencyDays: null, urgencyReason: 'Cancelada' }),
    ).toEqual({ tone: 'red', label: 'Cancelada' });

    expect(policyStatePill({ state: 'bien', urgencyDays: 120, urgencyReason: null })).toEqual({
      tone: 'green',
      label: 'Bien',
    });

    expect(policyStatePill({ state: 'sin_datos', urgencyDays: null, urgencyReason: null })).toEqual(
      {
        tone: 'gray',
        label: 'Sin datos',
      },
    );
  });

  it('explains Rechazo, Cancelada, and other policy states on hover', () => {
    expect(
      policyStateInfo({ state: 'por_renovar', urgencyDays: -2, urgencyReason: 'Rechazo' }),
    ).toContain('cobro domiciliado rechazado');
    expect(
      policyStateInfo({ state: 'cancelada', urgencyDays: null, urgencyReason: 'Cancelada' }),
    ).toContain('cancelación');
    expect(
      policyStateInfo({
        state: 'cancelada',
        urgencyDays: null,
        urgencyReason: 'Cancelada',
        reasonDetail: 'Cancelada por falta de pago',
      }),
    ).toBe('Cancelada por falta de pago.');
    expect(
      policyStateInfo({
        state: 'cancelada',
        urgencyDays: null,
        urgencyReason: 'Cancelada',
        reasonDetail: 'Cancelada',
      }),
    ).toContain('cancelación');
    expect(
      policyStateInfo({ state: 'por_renovar', urgencyDays: 5, urgencyReason: 'Renueva en 5d' }),
    ).toContain('vence');
    expect(policyStateInfo({ state: 'bien', urgencyDays: 120, urgencyReason: null })).toContain(
      'vigente',
    );
  });

  it('calls a carrier cancellation "reportada" until the agent confirms it', () => {
    const input = { state: 'cancelada', urgencyDays: null, urgencyReason: 'Cancelada' } as const;
    expect(policyStatePill(input, true)).toEqual({ tone: 'red', label: 'Cancelación reportada' });
    expect(policyStatePill(input, false).label).toBe('Cancelada');
  });
});
