import { describe, expect, it } from 'vitest';
import { captureFieldSchema } from '@insurance-agent-platform/contracts';
import { portalClient } from './client';
import { loadCaseFile, listCases } from './case-file';
import { correctCaseField, currentVersion, inspectCaseAction } from './correction';
import {
  ACTION,
  AT,
  CONVERSATION,
  SUBJECT,
  TENANT,
  correction,
  fakePortal,
  fixtureRows,
} from './test-support/fixture';

function expectBackendRead(
  calls: readonly { readonly url: URL; readonly init: RequestInit | undefined }[],
  path: string,
): URL {
  const call = calls.find(({ url }) => url.pathname === path);
  if (call === undefined) throw new Error('backend read was not made');
  expect(new Headers(call.init?.headers).get('Authorization')).toBe('Bearer synthetic-user-token');
  expect(call.init?.cache).toBe('no-store');
  expect(call.url.toString()).not.toContain('synthetic-user-token');
  return call.url;
}

describe('CRM-01 · user JWT reads the canonical case file and sends versioned corrections', () => {
  it('uses only portal_api, tenant and case filters, a user bearer and no-store; no credentials in URLs', async () => {
    const { client, calls } = fakePortal();
    const result = await loadCaseFile(client, { tenantId: TENANT, conversationId: CONVERSATION });
    expect(result.ok).toBe(true);
    expect(calls).toHaveLength(17);
    for (const { url, init } of calls.filter(({ url }) => url.pathname.startsWith('/rest/'))) {
      const headers = new Headers(init?.headers);
      expect(url.pathname).toMatch(/^\/rest\/v1\//);
      expect(url.searchParams.get('tenant_id')).toBe(`eq.${TENANT}`);
      expect(url.searchParams.get('conversation_id')).toBe(`eq.${CONVERSATION}`);
      expect(url.searchParams.has('order')).toBe(true);
      expect(url.toString()).not.toContain('synthetic-user-token');
      expect(headers.get('Authorization')).toBe('Bearer synthetic-user-token');
      expect(headers.get('Accept-Profile')).toBe('portal_api');
      expect(headers.has('x-vercel-protection-bypass')).toBe(false);
      expect(init?.cache).toBe('no-store');
      expect(init?.redirect).toBe('error');
    }
    const metadata = expectBackendRead(calls, '/portal/v1/capture-fields');
    expect(metadata.searchParams.get('catalog')).toBe('auto-common-v1');
    const assessment = expectBackendRead(
      calls,
      `/portal/v1/conversations/${CONVERSATION}/auto-intake`,
    );
    expect(assessment.searchParams.has('tenant_id')).toBe(false);
  });

  it('looks up only the explicitly chosen policy in the confirmed-term endpoint', async () => {
    const term = {
      policy_id: SUBJECT,
      issued_on: '2026-12-01',
      start_on: '2026-12-01',
      end_on: '2027-12-01',
      confirmation_id: ACTION,
    };
    const { client, calls } = fakePortal({ response: () => Response.json(term) });
    expect(await client.confirmedPolicyTerm(CONVERSATION, SUBJECT)).toEqual({
      ok: true,
      value: term,
    });
    const url = expectBackendRead(
      calls,
      `/portal/v1/conversations/${CONVERSATION}/confirmed-policy-term`,
    );
    expect([...url.searchParams]).toEqual([['policy_id', SUBJECT]]);
    expect(calls[0]?.init?.redirect).toBe('error');
    expect(await client.confirmedPolicyTerm(CONVERSATION, ACTION)).toEqual({
      ok: false,
      error: 'invalid_data',
    });
  });

  it('keeps an absent confirmed term separate from a transport failure', async () => {
    const { client } = fakePortal({ response: () => new Response(null, { status: 404 }) });
    expect(await client.confirmedPolicyTerm(CONVERSATION, SUBJECT)).toEqual({
      ok: false,
      error: 'not_found',
    });
  });

  it('pending is not applied; the exact subject, expected version and idempotency id go to the backend', async () => {
    const { client, calls } = fakePortal();
    expect(await correctCaseField(client, TENANT, correction)).toEqual({
      ok: true,
      value: { action_id: ACTION, status: 'pending' },
    });
    const posts = calls.filter(({ init }) => init?.method === 'POST');
    expect(posts).toHaveLength(1);
    expect(posts[0]?.url.toString()).toBe('https://backend.example.com/portal/v1/actions');
    const sent = posts[0]?.init?.body;
    if (typeof sent !== 'string') throw new Error('body not serialized');
    const body: unknown = JSON.parse(sent);
    expect(body).toEqual(correction);
    expect(new Headers(posts[0]?.init?.headers).get('x-vercel-protection-bypass')).toBe(
      'synthetic-bypass',
    );
  });

  it('retractions retain their current version, not version zero of a missing current value', async () => {
    const data = fixtureRows();
    const version = data.case_file_fact_versions?.[0];
    if (version === undefined) throw new Error('fixture version missing');
    data.case_file_facts = [];
    data.case_file_fact_versions = [
      {
        ...version,
        value_original: null,
        value_normalized: null,
        status: null,
        is_current: true,
        is_retraction: true,
        version: 3,
      },
    ];
    const { client, calls } = fakePortal({ rows: data });
    const file = await loadCaseFile(client, { tenantId: TENANT, conversationId: CONVERSATION });
    expect(
      file.ok && currentVersion(file.value, { subjectId: SUBJECT, field: 'vehiculos.marca' }),
    ).toBe(3);
    expect(await correctCaseField(client, TENANT, correction)).toEqual({
      ok: false,
      error: 'version_conflict',
    });
    expect(calls.some(({ init }) => init?.method === 'POST')).toBe(false);
  });

  it.each(['consent_pending', 'consent_refused'] as const)(
    '%s makes this UI adapter read-only without sending an action',
    async (flag) => {
      const data = fixtureRows();
      data.conversation_status = (data.conversation_status ?? []).map((row) => ({
        ...row,
        [flag]: true,
      }));
      const { client, calls } = fakePortal({ rows: data });
      expect(await correctCaseField(client, TENANT, correction)).toEqual({
        ok: false,
        error: flag,
      });
      expect(calls.some(({ init }) => init?.method === 'POST')).toBe(false);
    },
  );

  it('missing case never falls back to contacts or creates a conversation', async () => {
    const { client, calls } = fakePortal({ rows: {} });
    expect(await loadCaseFile(client, { tenantId: TENANT, conversationId: CONVERSATION })).toEqual({
      ok: false,
      error: 'not_found',
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url.pathname).toBe('/rest/v1/conversation_status');
  });

  it('cross-tenant rows and invalid contract shapes fail closed', async () => {
    for (const invalid of [
      { tenant_id: TENANT },
      { ...fixtureRows().conversation_status?.[0], tenant_id: ACTION },
    ]) {
      const { client } = fakePortal({ rows: { conversation_status: [invalid] } });
      expect(await listCases(client, TENANT)).toEqual({ ok: false, error: 'invalid_data' });
    }
  });

  it('a turn that moves during a multi-view read is stale and not shown as a complete snapshot', async () => {
    let statusReads = 0;
    const data = fixtureRows();
    const { client } = fakePortal({
      response: (url) => {
        if (!url.pathname.endsWith('/conversation_status')) return undefined;
        if (url.searchParams.get('offset') !== '0') return Response.json([]);
        statusReads += 1;
        return Response.json(
          data.conversation_status?.map((row) => ({
            ...row,
            last_turn: statusReads === 1 ? 2 : 3,
          })),
        );
      },
    });
    expect(await loadCaseFile(client, { tenantId: TENANT, conversationId: CONVERSATION })).toEqual({
      ok: false,
      error: 'stale',
    });
  });

  it('unknown subject and a browser that omits expected_version never submit', async () => {
    const { client, calls } = fakePortal();
    expect(await correctCaseField(client, TENANT, { ...correction, subject_id: ACTION })).toEqual({
      ok: false,
      error: 'unknown_subject',
    });
    const { expected_version: omitted, ...withoutVersion } = correction;
    expect(omitted).toBe(1);
    expect(await correctCaseField(client, TENANT, withoutVersion)).toEqual({
      ok: false,
      error: 'invalid_data',
    });
    expect(calls.some(({ init }) => init?.method === 'POST')).toBe(false);
  });

  it('a real rejection from the action view is explicit, especially a version conflict', async () => {
    const data = fixtureRows();
    data.portal_actions = [
      {
        tenant_id: TENANT,
        conversation_id: CONVERSATION,
        action_id: ACTION,
        kind: 'capture_field',
        status: 'rejected',
        reason: 'version_conflict',
        created_by_user_id: TENANT,
        created_at: AT,
        processed_at: AT,
      },
    ];
    const { client } = fakePortal({ rows: data });
    expect(
      await inspectCaseAction(client, {
        tenantId: TENANT,
        conversationId: CONVERSATION,
        actionId: ACTION,
      }),
    ).toEqual({
      ok: true,
      value: { action_id: ACTION, status: 'rejected', reason: 'version_conflict' },
    });
  });

  it('MFA failure is distinct from an empty list, and backend timeouts do not invent success', async () => {
    const { client } = fakePortal({ response: () => Response.json({}, { status: 403 }) });
    expect(await listCases(client, TENANT)).toEqual({ ok: false, error: 'mfa' });
    const offline = portalClient({
      supabaseUrl: 'https://db.example.com',
      publishableKey: 'publishable',
      accessToken: 'user',
      tenantId: TENANT,
      backendUrl: 'https://backend.example.com',
      bypassSecret: undefined,
      fetcher: () => Promise.reject(new Error('synthetic network failure')),
    });
    expect(await offline.capture(captureFieldSchema.parse(correction))).toEqual({
      ok: false,
      error: 'unavailable',
    });
  });

  it('reads the second ordered history page before deciding the expected version', async () => {
    const data = fixtureRows();
    const first = data.case_file_fact_versions?.[0];
    if (first === undefined) throw new Error('fixture version missing');
    const history = Array.from({ length: 201 }, (_, index) => ({
      ...first,
      version: index + 1,
      is_current: index === 200,
    }));
    data.case_file_facts = (data.case_file_facts ?? []).map((row) => ({ ...row, version: 201 }));
    const { client, calls } = fakePortal({
      rows: data,
      response: (url) => {
        if (!url.pathname.endsWith('/case_file_fact_versions')) return undefined;
        const offset = Number(url.searchParams.get('offset'));
        return Response.json(history.slice(offset, offset + 200));
      },
    });
    const file = await loadCaseFile(client, { tenantId: TENANT, conversationId: CONVERSATION });
    expect(
      file.ok && currentVersion(file.value, { subjectId: SUBJECT, field: 'vehiculos.marca' }),
    ).toBe(201);
    expect(
      calls
        .filter(({ url }) => url.pathname.endsWith('/case_file_fact_versions'))
        .map(({ url }) => [url.searchParams.get('offset'), url.searchParams.get('order')]),
    ).toEqual([
      ['0', 'fact_id,version'],
      ['200', 'fact_id,version'],
      ['201', 'fact_id,version'],
    ]);
  });

  it('a server cap of one row never conceals the latest history version', async () => {
    const data = fixtureRows();
    const first = data.case_file_fact_versions?.[0];
    if (first === undefined) throw new Error('fixture missing');
    const history = [
      { ...first, is_current: false },
      { ...first, version: 2, is_current: true },
    ];
    data.case_file_facts = (data.case_file_facts ?? []).map((row) => ({ ...row, version: 2 }));
    const { client } = fakePortal({
      rows: data,
      response: (url) => {
        if (!url.pathname.endsWith('/case_file_fact_versions')) return undefined;
        const offset = Number(url.searchParams.get('offset'));
        return Response.json(history.slice(offset, offset + 1));
      },
    });
    const file = await loadCaseFile(client, { tenantId: TENANT, conversationId: CONVERSATION });
    expect(
      file.ok && currentVersion(file.value, { subjectId: SUBJECT, field: 'vehiculos.marca' }),
    ).toBe(2);
  });

  it('retrying an already stored action lets the backend compare the same body despite a newer fact version', async () => {
    const data = fixtureRows();
    data.portal_actions = [
      {
        tenant_id: TENANT,
        conversation_id: CONVERSATION,
        action_id: ACTION,
        kind: 'capture_field',
        status: 'done',
        reason: null,
        created_by_user_id: TENANT,
        created_at: AT,
        processed_at: AT,
      },
    ];
    data.case_file_facts = (data.case_file_facts ?? []).map((row) => ({ ...row, version: 2 }));
    data.case_file_fact_versions = (data.case_file_fact_versions ?? []).map((row) => ({
      ...row,
      version: 2,
    }));
    const { client, calls } = fakePortal({
      rows: data,
      response: (_url, init) =>
        init?.method === 'POST'
          ? Response.json({ action_id: ACTION, status: 'done' }, { status: 202 })
          : undefined,
    });
    expect(await correctCaseField(client, TENANT, correction)).toEqual({
      ok: true,
      value: { action_id: ACTION, status: 'done' },
    });
    expect(calls.filter(({ init }) => init?.method === 'POST')).toHaveLength(1);
  });

  it('the same field on two people uses only the chosen person and that person’s current version', async () => {
    const data = fixtureRows();
    const second = '0193b2c4-0000-7000-8000-000000008008';
    const original = data.case_file_fact_versions?.[0];
    if (original === undefined) throw new Error('fixture missing');
    data.case_subjects = [
      {
        tenant_id: TENANT,
        conversation_id: CONVERSATION,
        subject_id: SUBJECT,
        subject_kind: 'person',
        roles: ['contacto'],
      },
      {
        tenant_id: TENANT,
        conversation_id: CONVERSATION,
        subject_id: second,
        subject_kind: 'person',
        roles: ['contratante'],
      },
    ];
    const versions = [
      {
        ...original,
        subject_id: SUBJECT,
        subject_kind: 'person',
        roles: ['contacto'],
        field: 'personas.nombres',
        version: 9,
      },
      {
        ...original,
        fact_id: second,
        subject_id: second,
        subject_kind: 'person',
        roles: ['contratante'],
        field: 'personas.nombres',
        version: 3,
      },
    ];
    data.case_file_fact_versions = versions;
    data.case_file_facts = versions;
    const { client, calls } = fakePortal({ rows: data });
    expect(
      await correctCaseField(client, TENANT, {
        ...correction,
        subject_id: second,
        field: 'personas.nombres',
        expected_version: 3,
        value: 'Laura Prueba',
      }),
    ).toEqual({ ok: true, value: { action_id: ACTION, status: 'pending' } });
    const post = calls.find(({ init }) => init?.method === 'POST');
    if (typeof post?.init?.body !== 'string') throw new Error('missing POST body');
    const body: unknown = JSON.parse(post.init.body);
    expect(body).toMatchObject({
      subject_id: second,
      expected_version: 3,
      field: 'personas.nombres',
    });
  });

  it('backend conflicts and sensitive-data rejections are never rendered as accepted', async () => {
    for (const [reason, extra, expected] of [
      ['version_conflict', {}, 'version_conflict'],
      [
        'spec_validation_failed',
        { spec_error: { kind: 'sensitive_data', path: 'value' } },
        'sensitive_data',
      ],
    ] as const) {
      const { client } = fakePortal({
        response: (_url, init) =>
          init?.method === 'POST'
            ? Response.json(
                {
                  type: 'urn:test',
                  title: 'Rejected',
                  status: reason === 'version_conflict' ? 409 : 422,
                  reason,
                  ...extra,
                },
                { status: reason === 'version_conflict' ? 409 : 422 },
              )
            : undefined,
      });
      expect(await correctCaseField(client, TENANT, correction)).toEqual({
        ok: false,
        error: expected,
        definitive: true,
        reason,
      });
    }
  });

  it.each([404, 200])(
    'missing or malformed catalog (%s) keeps case data visible and blocks every correction',
    async (status) => {
      const { client, calls } = fakePortal({
        response: (url) =>
          url.pathname === '/portal/v1/capture-fields'
            ? Response.json({ spec_hash: 'bad', fields: [] }, { status })
            : undefined,
      });
      const file = await loadCaseFile(client, { tenantId: TENANT, conversationId: CONVERSATION });
      expect(file.ok).toBe(true);
      expect(file.ok && file.value.catalog.ok).toBe(false);
      expect(file.ok && file.value.versions[0]?.value_original).toBe('Nissan');
      expect(await correctCaseField(client, TENANT, correction)).toEqual({
        ok: false,
        error: status === 404 ? 'not_configured' : 'invalid_data',
      });
      expect(calls.some(({ init }) => init?.method === 'POST')).toBe(false);
    },
  );

  it('an empty catalog is unavailable, not permission to fall back to free-text editors', async () => {
    const { client, calls } = fakePortal({
      response: (url) =>
        url.pathname === '/portal/v1/capture-fields'
          ? Response.json({ spec_hash: 'a'.repeat(64), fields: [] })
          : undefined,
    });
    expect(await correctCaseField(client, TENANT, correction)).toEqual({
      ok: false,
      error: 'invalid_data',
    });
    expect(calls.some(({ init }) => init?.method === 'POST')).toBe(false);
  });

  it('the server-action service rejects a list sentence before POST, then submits valid canonical codes', async () => {
    const data = fixtureRows();
    for (const key of ['case_file_facts', 'case_file_fact_versions'] as const)
      data[key] = (data[key] ?? []).map((row) => ({
        ...row,
        field: 'perfil_uso.uso',
        value_original: 'Particular',
        value_normalized: { kind: 'text', text: '["particular"]' },
      }));
    const { client, calls } = fakePortal({
      rows: data,
      response: (url) =>
        url.pathname === '/portal/v1/capture-fields'
          ? Response.json({
              spec_hash: 'a'.repeat(64),
              fields: [
                {
                  field: 'perfil_uso.uso',
                  subject: 'request',
                  prompt: 'Uso del auto',
                  type: {
                    kind: 'multi_enum',
                    values: ['particular', 'reparto', 'vago'],
                    exclusiveValues: ['vago'],
                  },
                },
              ],
            })
          : undefined,
    });
    expect(
      await correctCaseField(client, TENANT, {
        ...correction,
        field: 'perfil_uso.uso',
        value: 'particular,reparto',
      }),
    ).toEqual({ ok: false, error: 'invalid_data' });
    expect(calls.some(({ init }) => init?.method === 'POST')).toBe(false);
    expect(
      await correctCaseField(client, TENANT, {
        ...correction,
        field: 'perfil_uso.uso',
        value: '["particular","reparto"]',
      }),
    ).toEqual({ ok: true, value: { action_id: ACTION, status: 'pending' } });
  });
});
