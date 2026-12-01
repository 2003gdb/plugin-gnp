import { describe, expect, it } from 'vitest';
import { correctCaseField } from './correction';
import { TENANT, correction, fakePortal, fixtureRows } from './test-support/fixture';

function emptyCase() {
  const rows = fixtureRows();
  rows.case_file_facts = [];
  rows.case_file_fact_versions = [];
  rows.conversation_pending = [];
  return rows;
}

describe('CRM-01 · new catalog fields require the exact declared subject kind', () => {
  it('allows a request catalog field with no history or profile pending entry at expected version zero', async () => {
    const { client, calls } = fakePortal({ rows: emptyCase() });
    const action = { ...correction, expected_version: 0 };
    expect(await correctCaseField(client, TENANT, action)).toEqual({
      ok: true,
      value: { action_id: action.action_id, status: 'pending' },
    });
    const posts = calls.filter(({ init }) => init?.method === 'POST');
    expect(posts).toHaveLength(1);
    const body = posts[0]?.init?.body;
    if (typeof body !== 'string') throw new Error('backend action missing');
    const sent: unknown = JSON.parse(body);
    expect(sent).toEqual(action);
  });

  it.each(['person', 'vehicle'] as const)(
    'does not infer the request field on a %s subject',
    async (kind) => {
      const rows = emptyCase();
      rows.case_subjects = (rows.case_subjects ?? []).map((subject) => ({
        ...subject,
        subject_kind: kind,
      }));
      const { client, calls } = fakePortal({ rows });
      expect(
        await correctCaseField(client, TENANT, { ...correction, expected_version: 0 }),
      ).toEqual({
        ok: false,
        error: 'invalid_data',
      });
      expect(calls.some(({ init }) => init?.method === 'POST')).toBe(false);
    },
  );

  it('does not open an arbitrary non-catalog field just because the request subject exists', async () => {
    const { client, calls } = fakePortal({ rows: emptyCase() });
    expect(
      await correctCaseField(client, TENANT, {
        ...correction,
        field: 'inventado.campo',
        expected_version: 0,
      }),
    ).toEqual({ ok: false, error: 'invalid_data' });
    expect(calls.some(({ init }) => init?.method === 'POST')).toBe(false);
  });
});
