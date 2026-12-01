import { describe, expect, it } from 'vitest';
import {
  caseControlSchema,
  inspectControl,
  readAssistantSettings,
  submitAssistantControl,
  submitCaseControl,
} from './controls';
import { controlLocked, receiveControl } from './control-progress';
import type { ControlProgress } from './control-progress';
import type { EngineControl } from './controls';
import { ACTION, AT, CONVERSATION, TENANT, fakePortal, fixtureRows } from './test-support/fixture';

const actor = { tenantId: TENANT, role: 'agent_owner' as const };
const pause = caseControlSchema.parse({
  kind: 'pause_assistant',
  action_id: ACTION,
  conversation_id: CONVERSATION,
});
const message = caseControlSchema.parse({
  kind: 'send_agent_message',
  action_id: ACTION,
  conversation_id: CONVERSATION,
  text: 'Respuesta humana sintética',
});
const release = caseControlSchema.parse({ ...pause, kind: 'release_conversation' });
const setting: EngineControl = { kind: 'set_assistant_enabled', action_id: ACTION, enabled: false };
const posts = (calls: ReturnType<typeof fakePortal>['calls']) =>
  calls.filter(({ init }) => init?.method === 'POST');
const problem = (reason: string, status: number) =>
  Response.json(
    {
      type: `urn:insurance-agent-platform:problem:${reason}`,
      title: 'Synthetic rejection',
      reason,
      status,
    },
    { status },
  );
function rowsWithConsent(flag: 'consent_pending' | 'consent_refused') {
  const rows = fixtureRows();
  rows.conversation_status = (rows.conversation_status ?? []).map((row) => ({
    ...row,
    [flag]: true,
  }));
  return rows;
}
const storedAction = (overrides: Readonly<Record<string, unknown>> = {}) => ({
  tenant_id: TENANT,
  conversation_id: CONVERSATION,
  action_id: ACTION,
  kind: 'pause_assistant',
  status: 'pending',
  reason: null,
  created_by_user_id: TENANT,
  created_at: AT,
  processed_at: null,
  ...overrides,
});
function settingsRows() {
  return {
    ...fixtureRows(),
    agent_settings: [
      {
        tenant_id: TENANT,
        assistant_enabled: true,
        assistant_changed_at: null,
        assistant_changed_by_user_id: null,
      },
    ],
  };
}

describe('CRM-01 B3 · motor controls use the authenticated action boundary', () => {
  it.each([pause, message, release])(
    '$kind posts only its strict existing action to the backend',
    async (action) => {
      const { client, calls } = fakePortal();
      expect(await submitCaseControl(client, actor, action)).toEqual({
        ok: true,
        value: { action_id: ACTION, status: 'pending' },
      });
      expect(posts(calls)).toHaveLength(1);
      const sent = posts(calls)[0];
      expect(sent?.url.toString()).toBe('https://backend.example.com/portal/v1/actions');
      expect(sent?.init?.body).toBe(JSON.stringify(action));
      expect(new Headers(sent?.init?.headers).get('Authorization')).toBe(
        'Bearer synthetic-user-token',
      );
      expect(
        calls.every(({ url }) => !/contacts|messages|kapso|capture-fields/u.test(url.pathname)),
      ).toBe(true);
    },
  );
  it('a missing engine case or a foreign tenant never falls back to an old contact', async () => {
    const missing = fakePortal({ rows: { ...fixtureRows(), conversation_status: [] } });
    expect(await submitCaseControl(missing.client, actor, pause)).toMatchObject({
      ok: false,
      error: 'not_found',
    });
    expect(posts(missing.calls)).toHaveLength(0);
    const foreign = fakePortal({
      rows: {
        ...fixtureRows(),
        conversation_status: (fixtureRows().conversation_status ?? []).map((row) => ({
          ...row,
          tenant_id: CONVERSATION,
        })),
      },
    });
    expect(await submitCaseControl(foreign.client, actor, pause)).toMatchObject({
      ok: false,
      error: 'invalid_data',
    });
    expect(posts(foreign.calls)).toHaveLength(0);
  });
  it('the strict boundary refuses a legacy contact id, extra tenant, capture facts and unrelated action kinds', async () => {
    for (const action of [
      { ...pause, contact_id: CONVERSATION },
      { ...pause, tenant_id: TENANT },
      { ...message, facts: [] },
      { ...pause, kind: 'capture_field' },
    ]) {
      const { client, calls } = fakePortal();
      expect(await submitCaseControl(client, actor, action)).toMatchObject({
        ok: false,
        error: 'invalid_data',
        definitive: true,
      });
      expect(calls).toHaveLength(0);
    }
  });
  it('refusal blocks a new automatic return, but preserves human response and pause', async () => {
    for (const action of [message, pause, release]) {
      const { client, calls } = fakePortal({ rows: rowsWithConsent('consent_refused') });
      const result = await submitCaseControl(client, actor, action);
      if (action.kind === 'release_conversation') {
        expect(result).toMatchObject({ ok: false, error: 'consent_refused', definitive: true });
        expect(posts(calls)).toHaveLength(0);
      } else {
        expect(result.ok).toBe(true);
        expect(posts(calls)).toHaveLength(1);
      }
    }
  });
  it('pending consent keeps the existing release contract without fabricating acceptance or data', async () => {
    const { client, calls } = fakePortal({ rows: rowsWithConsent('consent_pending') });
    expect((await submitCaseControl(client, actor, release)).ok).toBe(true);
    expect(posts(calls)[0]?.init?.body).toBe(JSON.stringify(release));
  });
  it('a validated pre-queue window refusal retains the reason and does not pretend the message was sent', async () => {
    const { client } = fakePortal({
      response: (url) =>
        url.pathname === '/portal/v1/actions' ? problem('service_window_closed', 409) : undefined,
    });
    expect(await submitCaseControl(client, actor, message)).toEqual({
      ok: false,
      error: 'service_window_closed',
      definitive: true,
      reason: 'service_window_closed',
    });
  });
  it('a lost HTTP response retries the byte-identical body and UUID', async () => {
    let attempts = 0;
    const { client, calls } = fakePortal({
      response: (url) => {
        if (url.pathname !== '/portal/v1/actions') return undefined;
        attempts += 1;
        if (attempts === 1) throw new Error('synthetic lost response');
        return Response.json({ action_id: ACTION, status: 'done' }, { status: 202 });
      },
    });
    const first = await submitCaseControl(client, actor, message);
    expect(first).toEqual({ ok: false, error: 'unavailable' });
    expect(await submitCaseControl(client, actor, message)).toEqual({
      ok: true,
      value: { action_id: ACTION, status: 'done' },
    });
    expect(posts(calls)).toHaveLength(2);
    expect(posts(calls).map(({ init }) => init?.body)).toEqual([
      JSON.stringify(message),
      JSON.stringify(message),
    ]);
  });
  it('a known idempotent action is compared by the backend even after consent changes', async () => {
    const rows = rowsWithConsent('consent_refused');
    rows.portal_actions = [storedAction({ kind: 'release_conversation' })];
    const { client, calls } = fakePortal({ rows });
    expect((await submitCaseControl(client, actor, release)).ok).toBe(true);
    expect(posts(calls)).toHaveLength(1);
  });
  it.each(['done', 'pending', 'rejected'] as const)(
    'inspects the exact action receipt: %s',
    async (status) => {
      const { client, calls } = fakePortal({
        rows: {
          ...fixtureRows(),
          portal_actions: [
            storedAction({ status, reason: status === 'rejected' ? 'event_not_allowed' : null }),
          ],
        },
      });
      expect(await inspectControl(client, { tenantId: TENANT, action: pause })).toEqual({
        ok: true,
        value: {
          action_id: ACTION,
          status,
          ...(status === 'rejected' ? { reason: 'event_not_allowed' } : {}),
        },
      });
      expect(calls[0]?.url.searchParams.get('action_id')).toBe(`eq.${ACTION}`);
      expect(calls[0]?.url.searchParams.get('conversation_id')).toBe(`eq.${CONVERSATION}`);
    },
  );
  it.each([
    { tenant_id: CONVERSATION },
    { conversation_id: TENANT },
    { action_id: TENANT },
    { kind: 'send_agent_message' },
  ])('rejects an untrusted action receipt scope %j', async (change) => {
    const { client } = fakePortal({ rows: { portal_actions: [storedAction(change)] } });
    expect(await inspectControl(client, { tenantId: TENANT, action: pause })).toEqual({
      ok: false,
      error: 'invalid_data',
    });
  });
  it('global settings read agent_settings; only the owner posts a tenant-wide action without a case id', async () => {
    const { client, calls } = fakePortal({ rows: settingsRows() });
    expect(await readAssistantSettings(client, TENANT)).toMatchObject({
      ok: true,
      value: { assistant_enabled: true },
    });
    expect(
      await submitAssistantControl(client, { ...actor, role: 'inbox_operator' }, setting),
    ).toEqual({ ok: false, error: 'forbidden', definitive: true });
    expect(posts(calls)).toHaveLength(0);
    expect((await submitAssistantControl(client, actor, setting)).ok).toBe(true);
    expect(posts(calls)[0]?.init?.body).toBe(JSON.stringify(setting));
    expect(calls.every(({ url }) => !url.pathname.includes('agents'))).toBe(true);
  });
  it('global receipts require conversation_id null, the correct tenant and kind', async () => {
    const { client } = fakePortal({
      rows: {
        portal_actions: [
          storedAction({ kind: 'set_assistant_enabled', conversation_id: null, status: 'done' }),
        ],
      },
    });
    expect(await inspectControl(client, { tenantId: TENANT, action: setting })).toEqual({
      ok: true,
      value: { action_id: ACTION, status: 'done' },
    });
    expect(await inspectControl(client, { tenantId: CONVERSATION, action: setting })).toEqual({
      ok: false,
      error: 'invalid_data',
    });
  });
});

describe('CRM-01 B3 · stable intent and uncertainty', () => {
  const initial: ControlProgress = { action: message };
  it('a first definitive refusal allows a new intent while pending stays locked', () => {
    expect(
      controlLocked(
        receiveControl(initial, {
          ok: false,
          error: 'service_window_closed',
          definitive: true,
          reason: 'service_window_closed',
        }),
      ),
    ).toBe(false);
    expect(
      controlLocked(
        receiveControl(initial, { ok: true, value: { action_id: ACTION, status: 'pending' } }),
      ),
    ).toBe(true);
  });
  it('a refusal on a retry cannot erase an earlier uncertain or accepted submission', () => {
    const uncertain = receiveControl(initial, { ok: false, error: 'unavailable' });
    const refusedRetry = receiveControl(uncertain, {
      ok: false,
      error: 'forbidden',
      definitive: true,
      reason: 'forbidden_role',
    });
    expect(controlLocked(refusedRetry)).toBe(true);
    expect(refusedRetry.action).toBe(message);
    const pending = receiveControl(initial, {
      ok: true,
      value: { action_id: ACTION, status: 'pending' },
    });
    expect(
      controlLocked(receiveControl(pending, { ok: false, error: 'session', definitive: true })),
    ).toBe(true);
  });
  it.each(['done', 'rejected'] as const)(
    'a final %s receipt resolves uncertainty and unlocks a new intent',
    (status) => {
      const previous = receiveControl(initial, { ok: false, error: 'unavailable' });
      const receipt =
        status === 'done'
          ? { action_id: ACTION, status }
          : { action_id: ACTION, status, reason: 'event_not_allowed' as const };
      const next = receiveControl(previous, { ok: true, value: receipt });
      expect(controlLocked(next)).toBe(false);
      expect(next.uncertain).toBeUndefined();
      expect(next.failure).toBeUndefined();
      expect(next.action).toBe(message);
    },
  );
  it('a receipt of a different action cannot unlock or replace the original intent', () => {
    const result = receiveControl(initial, {
      ok: true,
      value: { action_id: TENANT, status: 'done' },
    });
    expect(result.action).toBe(message);
    expect(result.receipt).toBeUndefined();
    expect(result.failure?.error).toBe('invalid_data');
    expect(controlLocked(result)).toBe(true);
  });
  it('malformed responses and internal errors never become definitive refusals', async () => {
    for (const response of [
      problem('internal_error', 500),
      problem('service_window_closed', 403),
      Response.json({ unknown: true }, { status: 400 }),
    ]) {
      const { client } = fakePortal({
        response: (url) => (url.pathname === '/portal/v1/actions' ? response : undefined),
      });
      const outcome = await client.capture(message);
      expect(outcome.ok).toBe(false);
      expect(controlLocked(receiveControl(initial, outcome))).toBe(true);
    }
  });
});
