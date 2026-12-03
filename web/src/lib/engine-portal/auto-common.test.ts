import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  captureCatalogSchema,
  autoIntakeAssessmentSchema,
} from '@insurance-agent-platform/contracts';
import { CommonAutoIntake } from '@/components/crm/common-auto-intake';
import { availableCatalogFields } from '@/components/crm/catalog-fields';
import { CaseValueInput } from '@/components/crm/case-value-input';
import { loadCaseFile } from './case-file';
import { catalogInput } from './catalog-values';
import { correctCaseField } from './correction';
import {
  TENANT,
  CONVERSATION,
  SUBJECT,
  AT,
  correction,
  fakePortal,
  fixtureRows,
} from './test-support/fixture';

const catalog = captureCatalogSchema.parse({
  spec_hash: 'a'.repeat(64),
  catalog_version: 'auto-common/1',
  fields: [
    {
      field: 'personas.fecha_nacimiento',
      subject: 'person',
      type: { kind: 'date' },
      prompt: 'Fecha de nacimiento',
    },
    {
      field: 'personas.email',
      subject: 'person',
      type: { kind: 'email' },
      prompt: 'Correo de esta persona',
    },
    {
      field: 'personas.cp_fiscal',
      subject: 'person',
      type: { kind: 'postal_code' },
      prompt: 'Código postal',
    },
    {
      field: 'personas.rfc',
      subject: 'person',
      type: { kind: 'identifier' },
      prompt: 'RFC declarado',
    },
  ],
});
const assessment = autoIntakeAssessmentSchema.parse({
  tenant_id: TENANT,
  conversation_id: CONVERSATION,
  spec_hash: catalog.spec_hash,
  last_turn: 2,
  updated_at: AT,
  branch: 'AUTO',
  version: 1,
  state: 'HUMAN_REVIEW',
  fields: [
    {
      question: 'Q24',
      field: 'personas.fecha_nacimiento',
      subject_id: SUBJECT,
      subject_kind: 'person',
      role: 'conductor',
      required: true,
      reason: 'missing_value',
    },
  ],
  questions: ['Q24'],
});

function prepared(
  options: {
    readonly version?: number;
    readonly progress?: unknown;
    readonly kind?: 'person' | 'request';
  } = {},
) {
  const rows = fixtureRows();
  rows.case_subjects = [
    {
      tenant_id: TENANT,
      conversation_id: CONVERSATION,
      subject_id: SUBJECT,
      subject_kind: options.kind ?? 'person',
      roles: [],
    },
  ];
  rows.case_file_facts = [];
  rows.case_file_fact_versions = [];
  rows.conversation_pending = [];
  if (options.version !== undefined) {
    const [original] = fixtureRows().case_file_fact_versions ?? [];
    rows.case_file_fact_versions = [
      {
        ...original,
        field: 'personas.fecha_nacimiento',
        subject_kind: 'person',
        version: options.version,
      },
    ];
  }
  return fakePortal({
    rows,
    response: (url) => {
      if (url.pathname.endsWith('/capture-fields')) return Response.json(catalog);
      if (url.pathname.endsWith('/auto-intake'))
        return Response.json(options.progress ?? assessment);
      return undefined;
    },
  });
}

describe('AUTO-01 · common person data uses the same controlled case editor', () => {
  it('keeps a known person without roles editable and excludes a duplicated pending-field control', async () => {
    const { client, calls } = prepared();
    const result = await loadCaseFile(client, { tenantId: TENANT, conversationId: CONVERSATION });
    if (!result.ok) throw new Error('case fixture failed');
    const [person] = result.value.subjects;
    if (person === undefined) throw new Error('subject fixture missing');
    expect(availableCatalogFields(result.value, person).map((field) => field.field)).toEqual([
      'personas.email',
      'personas.cp_fiscal',
      'personas.rfc',
    ]);
    const action = {
      ...correction,
      field: 'personas.fecha_nacimiento',
      value: '1990-02-28',
      expected_version: 0,
    };
    expect(await correctCaseField(client, TENANT, action)).toEqual({
      ok: true,
      value: { action_id: action.action_id, status: 'pending' },
    });
    const posted = calls.find(({ init }) => init?.method === 'POST')?.init?.body;
    if (typeof posted !== 'string') throw new Error('expected a backend action');
    expect(JSON.parse(posted)).toEqual(action);
    expect(
      calls
        .find(({ url }) => url.pathname.endsWith('/capture-fields'))
        ?.url.searchParams.get('catalog'),
    ).toBe('auto-common-v1');
    expect(renderToStaticMarkup(createElement(CommonAutoIntake, { file: result.value }))).toContain(
      'Revisión humana requerida',
    );
  });
  it('retains stale-version rejection and does not reassign a personal field to the request', async () => {
    const stale = prepared({ version: 2 });
    expect(
      await correctCaseField(stale.client, TENANT, {
        ...correction,
        field: 'personas.fecha_nacimiento',
        value: '1990-02-28',
        expected_version: 1,
      }),
    ).toEqual({ ok: false, error: 'version_conflict' });
    expect(stale.calls.some(({ init }) => init?.method === 'POST')).toBe(false);
    const wrong = prepared({ kind: 'request', progress: { ...assessment, fields: [] } });
    expect(
      await correctCaseField(wrong.client, TENANT, {
        ...correction,
        field: 'personas.fecha_nacimiento',
        value: '1990-02-28',
        expected_version: 0,
      }),
    ).toEqual({ ok: false, error: 'invalid_data' });
    expect(wrong.calls.some(({ init }) => init?.method === 'POST')).toBe(false);
  });
  it.each([
    { ...assessment, tenant_id: '11111111-1111-4111-8111-111111111111' },
    { ...assessment, conversation_id: '11111111-1111-4111-8111-111111111111' },
  ])('never accepts progress from a different tenant or conversation', async (progress) => {
    const { client } = prepared({ progress });
    expect(await client.autoIntake(CONVERSATION)).toEqual({ ok: false, error: 'invalid_data' });
  });
  it.each([
    { ...assessment, last_turn: 1 },
    { ...assessment, updated_at: '2026-11-27T10:00:00.000001+00:00' },
    { ...assessment, spec_hash: 'b'.repeat(64) },
  ])(
    'does not display preparation evaluated for an older/different case snapshot',
    async (progress) => {
      const { client } = prepared({ progress });
      expect(
        await loadCaseFile(client, { tenantId: TENANT, conversationId: CONVERSATION }),
      ).toEqual({ ok: false, error: 'stale' });
    },
  );
  it('uses date/email inputs, preserves identifiers and leading zeroes, and rejects invalid dates', () => {
    for (const field of catalog.fields) {
      const html = renderToStaticMarkup(
        createElement(CaseValueInput, { metadata: field, current: undefined, disabled: false }),
      );
      if (field.type.kind === 'date') {
        expect(html).toContain('type="date"');
        expect(catalogInput(field, '1990-02-31')).toEqual({ ok: false, error: 'invalid_data' });
        expect(catalogInput(field, '1990-02-28')).toEqual({ ok: true, value: '1990-02-28' });
      } else if (field.type.kind === 'email') {
        expect(html).toContain('type="email"');
        expect(catalogInput(field, 'invalid email')).toEqual({ ok: false, error: 'invalid_data' });
      } else if (field.type.kind === 'postal_code') {
        expect(catalogInput(field, '01234')).toEqual({ ok: true, value: '01234' });
        expect(catalogInput(field, '1234')).toEqual({ ok: false, error: 'invalid_data' });
      } else if (field.type.kind === 'identifier') {
        expect(catalogInput(field, 'ABCD900228123')).toEqual({ ok: true, value: 'ABCD900228123' });
      }
    }
  });
});
