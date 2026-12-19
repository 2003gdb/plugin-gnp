import { describe, expect, it } from 'vitest';
import { crmAttentionIssue } from '@/lib/crm/attention-reasons';

describe('CRM attention issues', () => {
  it('keeps the second-factor notice out of commercial views', () => {
    expect(crmAttentionIssue('mfa')).toBeUndefined();
  });

  it('keeps real read failures visible', () => {
    expect(crmAttentionIssue('unavailable')).toBe('unavailable');
    expect(crmAttentionIssue(undefined)).toBeUndefined();
  });
});
