import { describe, expect, it } from 'vitest';
import {
  hasUpdatedPolicies,
  rolledBackText,
  UNDO_PARTIAL_NOTE,
} from './upload-result-views';
import type { SaveResult } from './use-upload-flow';

function saved(updatedPolicies: number, newPolicies = 0): SaveResult {
  return {
    name: 'reporte.xlsx',
    carrierLabel: 'Quálitas',
    reportTitle: 'Renovaciones',
    status: 'saved',
    uploadId: '00000000-0000-4000-8000-000000000001',
    counts: { observations: 4, newContacts: 0, newPolicies, updatedPolicies },
  };
}

describe('upload undo scope messaging', () => {
  it('flags when an upload modified existing policies so the UI warns what Undo preserves', () => {
    expect(hasUpdatedPolicies([saved(0, 2)])).toBe(false);
    expect(hasUpdatedPolicies([saved(3, 1)])).toBe(true);
    expect(UNDO_PARTIAL_NOTE).toContain('pólizas existentes');
  });

  it('states clearly after rollback when existing policy updates were kept', () => {
    expect(rolledBackText({ deletedPolicies: 2, deletedContacts: 1 }, false)).toBe(
      'Se deshizo la carga. Se quitaron 2 pólizas nuevas.',
    );
    expect(rolledBackText({ deletedPolicies: 1, deletedContacts: 0 }, true)).toBe(
      'Se deshizo la carga. Se quitaron 1 póliza nueva. Los cambios aplicados a pólizas existentes se conservaron.',
    );
  });
});
