import { expect, it, vi } from 'vitest';
import { POLICY_DETAIL_SECTIONS } from './policy-details-form';
import { DETAIL_TAB_SECTIONS, tabOfSection } from './policy-detail-tabs';

vi.mock('./edit-field', () => ({ FieldRow: () => null }));
vi.mock('./policy-review-flow', () => ({ ReviewBanner: () => null, usePolicyReviewFlow: () => null }));

it('places every form section in exactly one tab', () => {
  const listed = Object.values(DETAIL_TAB_SECTIONS).flat();
  expect([...listed].sort()).toEqual(POLICY_DETAIL_SECTIONS.map(({ title }) => title).sort());
});

it('keeps Cancelación in the first tab, Póliza', () => {
  expect(tabOfSection('Cancelación')).toBe('poliza');
});

it('puts payment sections in Cobro', () => {
  expect(tabOfSection('Cobro')).toBe('cobro');
  expect(tabOfSection('Prima y comisión')).toBe('cobro');
});
