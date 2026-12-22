import { describe, expect, it } from 'vitest';
import { DEFAULT_COUNTRY_CODE } from '@/lib/crm/document-extraction/phone';
import { read } from '@/lib/crm/document-extraction/types';
import type { NewClientDraft } from '@/lib/crm/new-client';
import {
  clientDialogDraftKey,
  DRAFT_TTL_MS,
  hasClientDialogProgress,
  hasManualProgress,
  hasPolicyWizardProgress,
  isDraftFresh,
  policyWizardDraftKey,
} from './intake-draft-store';

function emptyManual(): NewClientDraft {
  return {
    person: {},
    phone: { countryCode: DEFAULT_COUNTRY_CODE, number: '' },
    policies: [{ fields: {}, vehicle: {} }],
  };
}

describe('intake draft store helpers', () => {
  it('builds isolated keys per scope, contact, and dialog mode', () => {
    expect(policyWizardDraftKey('agent-a')).not.toBe(policyWizardDraftKey('agent-b'));
    expect(clientDialogDraftKey('agent-a', 'client-1', true)).not.toBe(
      clientDialogDraftKey('agent-a', 'client-1', false),
    );
    expect(clientDialogDraftKey('agent-a', 'client-1', true)).not.toBe(
      clientDialogDraftKey('agent-a', 'client-2', true),
    );
  });

  it('detects meaningful progress across files, typed edits, OCR reads, and wizard steps', () => {
    const empty = emptyManual();
    expect(hasManualProgress(empty)).toBe(false);
    expect(
      hasPolicyWizardProgress({
        step: 'file',
        newPolicyHolder: false,
        recipient: undefined,
        manual: empty,
        documents: {},
        files: [],
      }),
    ).toBe(false);
    expect(
      hasClientDialogProgress({
        step: 'documentos',
        manual: empty,
        documents: {},
        files: [],
      }),
    ).toBe(false);

    expect(
      hasManualProgress({
        ...empty,
        policies: [{ fields: { insurer: 'GNP' }, vehicle: {} }],
      }),
    ).toBe(true);

    expect(
      hasPolicyWizardProgress({
        step: 'file',
        newPolicyHolder: false,
        recipient: undefined,
        manual: empty,
        documents: {},
        files: [{ id: 'f-1' }],
      }),
    ).toBe(true);

    expect(
      hasPolicyWizardProgress({
        step: 'match',
        newPolicyHolder: false,
        recipient: undefined,
        manual: empty,
        documents: {},
        files: [],
      }),
    ).toBe(true);

    expect(
      hasClientDialogProgress({
        step: 'documentos',
        manual: empty,
        documents: { poliza: { fields: { insurer: read('GNP', true) } } },
        files: [],
      }),
    ).toBe(true);
  });

  it('expires drafts older than the configured TTL', () => {
    const now = 1_800_000_000_000;
    expect(isDraftFresh(now - 1000, now)).toBe(true);
    expect(isDraftFresh(now - DRAFT_TTL_MS, now)).toBe(true);
    expect(isDraftFresh(now - DRAFT_TTL_MS - 1, now)).toBe(false);
    expect(isDraftFresh(Number.NaN, now)).toBe(false);
  });
});
