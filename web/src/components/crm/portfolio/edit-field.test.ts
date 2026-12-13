import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { fieldDef } from '@/lib/crm/portfolio-fields';
import { FieldRow, shownNumber } from './edit-field';

vi.mock('../contact-editing', () => ({
  useContactEditing: () => ({ blocked: false, restoredPolicyFields: new Map(), saveRow: vi.fn() }),
}));

const premium = fieldDef('policy', 'total_premium');
if (premium === undefined) throw new Error('no total_premium');

describe('shownNumber · a typed amount reads like a reloaded one', () => {
  it('formats money once the field is left', () => {
    expect(shownNumber(premium, '1000')).toBe('$1,000.00');
    expect(shownNumber(premium, '$1,000.00')).toBe('$1,000.00');
  });
  it('keeps empty and unreadable text as typed', () => {
    expect(shownNumber(premium, '')).toBe('');
    expect(shownNumber(premium, 'mil')).toBe('mil');
  });
});

describe('policy amount fields', () => {
  const target = { entity: 'policy', id: 'policy-1', updatedAt: '' } as const;

  it.each([
    [1250.5, '1,250.50'],
    [null, ''],
  ])('keeps the currency sign separate from the editable amount %s', (value, shown) => {
    const html = renderToStaticMarkup(createElement(FieldRow, { def: premium, value, target }));
    expect(html).toContain('>$</span>');
    expect(html).toContain(`value="${shown}"`);
    expect(html).not.toContain('value="$');
  });

  it('does not prefix a payment count', () => {
    const def = fieldDef('policy', 'payments_count');
    if (def === undefined) throw new Error('no payments_count');
    const html = renderToStaticMarkup(createElement(FieldRow, { def, value: 3, target }));
    expect(html).not.toContain('>$</span>');
    expect(html).toContain('value="3"');
  });
});
