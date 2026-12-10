import { describe, expect, it, vi } from 'vitest';
import { fieldDef } from '@/lib/crm/portfolio-fields';
import { shownNumber } from './edit-field';

vi.mock('../contact-editing', () => ({ useContactEditing: vi.fn() }));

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
