import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CasePicker, selectedLinkedCase } from './case-picker';
import { CONTACT_A, CONTACT_B } from './test-contact';
describe('CRM-01 · explicit case choice inside a historical contact', () => {
  it.each([{ ids: [CONTACT_A] }, { ids: [CONTACT_A, CONTACT_B] }])(
    'never picks the first linked case automatically: %j',
    ({ ids: choices }) => {
      const html = renderToStaticMarkup(
        createElement(CasePicker, {
          links: { ids: choices, message: null, mfa: false },
          selected: '',
          onSelect: () => undefined,
        }),
      );
      expect(html).toContain('<option value="" selected="">Elige un expediente</option>');
      expect(html).not.toContain('value="' + CONTACT_A + '" selected');
      expect(html).not.toContain('<form');
    },
  );
  it('preserves an explicit eligible choice and clears it if the association was removed', () => {
    expect(selectedLinkedCase([CONTACT_A, CONTACT_B], CONTACT_B)).toBe(CONTACT_B);
    expect(selectedLinkedCase([CONTACT_A], CONTACT_B)).toBe('');
  });
});
