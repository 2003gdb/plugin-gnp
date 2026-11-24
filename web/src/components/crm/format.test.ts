import { describe, expect, it } from 'vitest';
import { formatDay } from './format';

describe('formatDay', () => {
  it('shows the same calendar day, without shifting it by time zone', () => {
    expect(formatDay('2026-12-01')).toMatch(/^1 dic/);
    expect(formatDay('2026-01-31')).toMatch(/^31 ene/);
  });
});
