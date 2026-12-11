import { describe, expect, it } from 'vitest';
import { FIELDS, fieldDef, parseFieldValue, showValue } from './portfolio-fields';
import { profileFieldShown } from './profile-questions';

const perfil = FIELDS.filter((f) => f.section === 'Perfil').map((f) => f.field);

describe('client profile questions', () => {
  it('asks the owner list in Perfil, after business and job', () => {
    expect(perfil).toEqual([
      'business',
      'occupation',
      'notes',
      'age',
      'marital_status',
      'income_range',
      'conditions',
      'conditions_status',
      'medical_service',
      'medical_service_other',
      'retirement',
      'retirement_other',
    ]);
  });

  it('keeps answers to the listed options and shows their labels', () => {
    const income = fieldDef('contact', 'income_range');
    const retirement = fieldDef('contact', 'retirement');
    if (income === undefined || retirement === undefined) throw new Error('missing fields');
    expect(parseFieldValue(income, '20_40')).toEqual({ ok: true, value: '20_40' });
    expect(parseFieldValue(income, '1000_2000').ok).toBe(false);
    expect(showValue(income, 'mas_40')).toBe('Más de $40,000');
    expect(showValue(retirement, 'decimo_transitorio')).toBe('Décimo transitorio');
    const marital = fieldDef('contact', 'marital_status');
    if (marital === undefined) throw new Error('missing marital_status');
    expect(parseFieldValue(marital, 'union_libre')).toEqual({ ok: true, value: 'union_libre' });
    expect(parseFieldValue(marital, 'comprometido').ok).toBe(false);
    expect(showValue(marital, 'separado')).toBe('Separado(a)');
  });

  it('marks a relative as an economic dependent from Familia', () => {
    const dependent = fieldDef('contact', 'economic_dependent');
    expect(dependent?.section).toBe('Familia');
    expect(dependent?.kind).toBe('bool');
  });

  it('shows a follow-up only when the answer before asks for it', () => {
    expect(profileFieldShown('conditions_status', { conditions: true })).toBe(true);
    expect(profileFieldShown('conditions_status', { conditions: false })).toBe(false);
    expect(profileFieldShown('conditions_status', {})).toBe(false);
    expect(profileFieldShown('medical_service_other', { medical_service: 'otro' })).toBe(true);
    expect(profileFieldShown('medical_service_other', { medical_service: 'imss' })).toBe(false);
    expect(profileFieldShown('retirement_other', { retirement: 'otro' })).toBe(true);
    expect(profileFieldShown('retirement_other', { retirement: 'afore' })).toBe(false);
    expect(profileFieldShown('income_range', {})).toBe(true);
  });
});
