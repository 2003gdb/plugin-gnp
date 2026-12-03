import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { roleOf } = await import('./admins');

describe('roleOf', () => {
  const owner = '11111111-1111-4111-8111-111111111111';
  const named = '22222222-2222-4222-8222-222222222222';

  it('owners come from the env allowlist, named admins from the table', () => {
    expect(roleOf(owner, [owner], [])).toBe('owner');
    expect(roleOf(named, [owner], [named])).toBe('admin');
  });

  it('an owner listed in both stays owner', () => {
    expect(roleOf(owner, [owner], [owner])).toBe('owner');
  });

  it('denies without a session or when on neither list', () => {
    expect(roleOf(null, [owner], [named])).toBeNull();
    expect(roleOf('33333333-3333-4333-8333-333333333333', [owner], [named])).toBeNull();
    expect(roleOf(owner, [], [])).toBeNull();
  });
});
