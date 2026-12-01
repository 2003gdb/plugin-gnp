import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { caseSubjectRowSchema, captureFieldsSchema } from '@insurance-agent-platform/contracts';
import { loadCaseFile } from '@/lib/engine-portal/case-file';
import type { CaseFile } from '@/lib/engine-portal/case-file';
import {
  CONVERSATION,
  TENANT,
  SUBJECT,
  fakePortal,
} from '@/lib/engine-portal/test-support/fixture';
import { availableCatalogFields, selectedCatalogTarget } from './catalog-fields';
import { NewCaseField } from './new-case-field';
async function prepared() {
  const loaded = await loadCaseFile(fakePortal().client, {
    tenantId: TENANT,
    conversationId: CONVERSATION,
  });
  if (!loaded.ok) throw new Error('fixture invalid');
  const subject = loaded.value.subjects.find((row) => row.subject_kind === 'request');
  if (subject === undefined) throw new Error('request subject missing');
  const person = caseSubjectRowSchema.parse({
    tenant_id: TENANT,
    conversation_id: CONVERSATION,
    subject_id: '33333333-3333-4333-8333-333333333333',
    subject_kind: 'person',
    roles: ['contratante'],
  });
  const catalog = captureFieldsSchema.parse({
    spec_hash: 'a'.repeat(64),
    fields: [
      {
        field: 'vehiculos.version',
        subject: 'request',
        prompt: 'Versión declarada',
        type: { kind: 'text' },
      },
    ],
  });
  const file: CaseFile = {
    ...loaded.value,
    subjects: [...loaded.value.subjects, person],
    catalog: { ok: true, value: catalog },
  };
  return { file, subject };
}
describe('CRM-01 · add only metadata-compatible fields to the explicitly selected subject', () => {
  it('targets the exact case/request at version zero without borrowing another subject’s history', async () => {
    const { file, subject } = await prepared();
    expect(availableCatalogFields(file, subject).map((entry) => entry.field)).toEqual([
      'vehiculos.version',
    ]);
    expect(selectedCatalogTarget(file, subject, 'vehiculos.version')).toEqual({
      conversationId: CONVERSATION,
      subjectId: SUBJECT,
      field: 'vehiculos.version',
      version: 0,
    });
    const person = file.subjects.find((row) => row.subject_kind === 'person');
    if (person === undefined) throw new Error('person fixture missing');
    expect(availableCatalogFields(file, person)).toEqual([]);
    expect(selectedCatalogTarget(file, person, 'vehiculos.version')).toBeNull();
    expect(
      selectedCatalogTarget(
        file,
        { ...subject, subject_id: '44444444-4444-4444-8444-444444444444' },
        'vehiculos.version',
      ),
    ).toBeNull();
  });
  it('offers no initial field or fallback editor when catalog/consent is unavailable', async () => {
    const { file, subject } = await prepared();
    const operations = {
      submit: () => Promise.resolve({ ok: false as const, error: 'unavailable' as const }),
      inspect: () => Promise.resolve({ ok: false as const, error: 'unavailable' as const }),
      reload: () => Promise.resolve(),
    };
    const html = renderToStaticMarkup(
      createElement(NewCaseField, { file, subject, operations, disabled: false }),
    );
    expect(html).toContain('<option value="" selected="">Elige un dato para este sujeto</option>');
    expect(html).not.toContain('Enviar corrección');
    const missing: CaseFile = { ...file, catalog: { ok: false, error: 'unavailable' } };
    expect(
      renderToStaticMarkup(
        createElement(NewCaseField, { file: missing, subject, operations, disabled: false }),
      ),
    ).toBe('');
    expect(
      selectedCatalogTarget(
        { ...file, status: { ...file.status, consent_pending: true } },
        subject,
        'vehiculos.version',
      ),
    ).toBeNull();
    expect(
      selectedCatalogTarget(
        { ...file, status: { ...file.status, consent_refused: true } },
        subject,
        'vehiculos.version',
      ),
    ).toBeNull();
  });
});
