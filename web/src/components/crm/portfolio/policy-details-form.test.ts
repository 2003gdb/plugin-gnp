import { expect, it, vi } from 'vitest';
import { FIELDS } from '@/lib/crm/portfolio-fields';
import { POLICY_DETAIL_SECTIONS } from './policy-details-form';

vi.mock('./edit-field', () => ({ FieldRow: () => null }));
vi.mock('./policy-review-flow', () => ({ ReviewBanner: () => null, usePolicyReviewFlow: () => null }));

it('shows every editable policy field exactly once', () => {
  const editable = FIELDS.filter(({ entity }) => entity === 'policy').map(({ field }) => field);
  const displayed = POLICY_DETAIL_SECTIONS.flatMap(({ fields }) => [...fields]);
  expect(displayed.sort()).toEqual(editable.sort());
});
