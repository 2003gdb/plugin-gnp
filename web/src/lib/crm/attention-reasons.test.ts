import { describe, expect, it } from 'vitest';
import { phoneKey, reasonOf } from './attention-reasons';

describe('reasonOf', () => {
  it('puts the conversations that need César in the "Por atender" tab', () => {
    expect(reasonOf({ crm_stage: 'requiere_agente', situation: 'ended' })).toBe('te_busca');
    expect(reasonOf({ crm_stage: 'listo', situation: 'with_agent' })).toBe('cotizar');
    expect(reasonOf({ crm_stage: 'en_proceso', situation: 'paused' })).toBe('pausa');
  });

  it('leaves out what the bot is handling and what is closed', () => {
    expect(reasonOf({ crm_stage: 'en_proceso', situation: 'awaiting_customer' })).toBeNull();
    expect(reasonOf({ crm_stage: 'nuevo', situation: 'not_started' })).toBeNull();
    expect(reasonOf({ crm_stage: 'cerrado', situation: 'paused' })).toBeNull();
  });
});

describe('phoneKey', () => {
  it('matches the same Mexican number written with 52, 521 or without a prefix', () => {
    expect(phoneKey('5214433381082')).toBe('4433381082');
    expect(phoneKey('524433381082')).toBe('4433381082');
    expect(phoneKey('+52 443 338 1082')).toBe('4433381082');
  });

  it('has no key for an empty or short value', () => {
    expect(phoneKey(null)).toBeNull();
    expect(phoneKey('12345')).toBeNull();
  });
});
