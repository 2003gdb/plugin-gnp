import { describe, expect, it } from 'vitest';
import { gnpFormValues } from './gnp-settings';

describe('gnpFormValues', () => {
  it('shows defaults when nothing is saved yet', () => {
    expect(gnpFormValues(null)).toEqual({
      business_name: '',
      payment_channel: 'Intermediario',
      discounts: '',
      special_authorization: false,
      agent_cua: '',
      agent_contract: '',
      agent_folio: '',
      agent_da: '',
      distribution_pct: '',
      commission_cession_pct: '',
    });
  });

  it('shows saved values as text, keeping a zero percentage', () => {
    const values = gnpFormValues({
      business_name: 'Negocio',
      discounts: ['Experiencia', 'Pago único'],
      special_authorization: true,
      distribution_pct: 0,
      commission_cession_pct: 12.5,
    });
    expect(values.discounts).toBe('Experiencia, Pago único');
    expect(values.special_authorization).toBe(true);
    expect(values.distribution_pct).toBe('0');
    expect(values.commission_cession_pct).toBe('12.5');
  });
});
