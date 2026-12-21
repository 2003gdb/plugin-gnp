import { describe, expect, it } from 'vitest';
import { templateSlots, type WhatsAppTemplate } from './message-template';

const id = (n: number): string => `00000000-0000-4000-8000-00000000000${String(n)}`;

describe('templateSlots', () => {
  it('gives one template per case, named after it, General last', () => {
    let n = 0;
    const slots = templateSlots([], () => id(++n));
    expect(slots.map(({ name }) => name)).toEqual([
      'Cobranza',
      'Cobro rechazado',
      'Renovación',
      'Cancelación',
      'General',
    ]);
    expect(slots.every(({ message }) => message === '')).toBe(true);
  });

  it('keeps a saved template id and message, renamed to its case', () => {
    const saved: WhatsAppTemplate[] = [
      { id: id(9), name: 'Nueva plantilla', message: 'Hola {{nombre}}', reason: 'renovacion' },
      { id: id(8), name: 'Suelta', message: 'Sin caso', reason: null },
    ];
    const slots = templateSlots(saved, () => id(1));
    expect(slots.find(({ reason }) => reason === 'renovacion')).toEqual({
      id: id(9),
      name: 'Renovación',
      message: 'Hola {{nombre}}',
      reason: 'renovacion',
    });
    expect(slots.some(({ id: slotId }) => slotId === id(8))).toBe(false);
  });
});
