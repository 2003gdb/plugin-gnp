import { describe, expect, it } from 'vitest';
import { templateMessageFor, templateSlots, type WhatsAppTemplate } from './message-template';
import { attentionTemplateCase, TEMPLATE_CASES } from './template-cases';

const id = (n: number): string => `00000000-0000-4000-8000-00000000000${String(n)}`;

describe('templateSlots', () => {
  it('shows every case with the message it sends, General last', () => {
    const slots = templateSlots([], () => id(1));
    expect(slots.map(({ name }) => name)).toEqual(TEMPLATE_CASES.map(({ label }) => label));
    expect(slots.at(-1)?.reason).toBe('general');
    for (const slot of slots) {
      if (slot.reason !== null) expect(templateMessageFor([], slot.reason)).toBe(slot.message);
    }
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

describe('templateMessageFor', () => {
  it('falls back to General when a case is left empty', () => {
    const saved: WhatsAppTemplate[] = [
      { id: id(1), name: 'Cumpleaños', message: ' ', reason: 'cumpleanos' },
      { id: id(2), name: 'General', message: 'Hola {{nombre}}', reason: 'general' },
    ];
    expect(templateMessageFor(saved, 'cumpleanos')).toBe('Hola {{nombre}}');
  });
});

describe('attentionTemplateCase', () => {
  it('splits payments by grace and maps a client message', () => {
    expect(attentionTemplateCase('rechazo', 'in_grace')).toBe('rechazo_gracia');
    expect(attentionTemplateCase('cobranza', 'grace_expired')).toBe('cobranza_sin_cobertura');
    expect(attentionTemplateCase('renovacion', 'in_grace')).toBe('renovacion');
    expect(attentionTemplateCase('bot', null)).toBe('mensaje');
  });
});
