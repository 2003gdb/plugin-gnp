import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { listIssue } = await import('./clients-page');

describe('listIssue', () => {
  it('hides the second-factor notice on the clients list', () => {
    expect(listIssue('mfa')).toBeUndefined();
  });

  it('keeps real read failures visible', () => {
    expect(listIssue('unavailable')).toBe('unavailable');
    expect(listIssue(undefined)).toBeUndefined();
  });
});
