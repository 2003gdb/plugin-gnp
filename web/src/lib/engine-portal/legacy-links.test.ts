import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { linkLegacyContactSchema } from '@insurance-agent-platform/contracts';
import { LegacyCaseLink } from '@/components/crm/legacy-case-link';
import {
  inspectLegacyLink,
  loadLegacyAssociation,
  readLegacyLinks,
  submitLegacyLink,
  submitLegacyLinkFromSession,
} from './legacy-links';
import type { LegacyContact, LegacyDirectory } from './legacy-links';
import { controlLocked, receiveControl } from './control-progress';
import { eligibleLegacyChoice, refreshedLegacyChoice } from './legacy-selection';
import type { ActionAccepted } from '@insurance-agent-platform/contracts';
import type { PortalResult } from './result';
import { ACTION, AT, CONVERSATION, TENANT, fakePortal, fixtureRows } from './test-support/fixture';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const CONTACT = '00000000-0000-4000-8000-000000000031';
const SECOND = '00000000-0000-4000-8000-000000000032';
const OTHER = '00000000-0000-4000-8000-000000000033';
const action = linkLegacyContactSchema.parse({
  kind: 'link_legacy_contact',
  action_id: ACTION,
  conversation_id: CONVERSATION,
  legacy_contact_id: CONTACT,
});
const actor = { tenantId: TENANT, role: 'agent_owner' as const };
const key = { tenantId: TENANT, conversationId: CONVERSATION };
const contact: LegacyContact = {
  id: CONTACT,
  agent_id: TENANT,
  name: 'Contacto sintético',
  wa_id: '15550000001',
};
const binding = {
  tenant_id: TENANT,
  conversation_id: CONVERSATION,
  legacy_contact_id: CONTACT,
  customer_id: null,
  linked_by_user_id: TENANT,
  linked_at: AT,
  action_id: ACTION,
};
const directory = (contacts: readonly LegacyContact[] = [contact]): LegacyDirectory => ({
  list: () => Promise.resolve({ ok: true, value: contacts }),
});
const posts = (calls: ReturnType<typeof fakePortal>['calls']) =>
  calls.filter(({ init }) => init?.method === 'POST');
const dataset = () => {
  const empty: Record<string, unknown>[] = [];
  return { ...fixtureRows(), legacy_contact_cases: empty };
};

describe('CRM B4 · explicit contact association without inference or a second writable case file', () => {
  it('does not choose a contact even when two contacts share the same channel identity', async () => {
    const { client } = fakePortal({ rows: dataset() });
    const second = { ...contact, id: SECOND, name: 'Otro contacto sintético' };
    const result = await loadLegacyAssociation(client, directory([contact, second]), key);
    expect(result).toEqual({
      ok: true,
      value: {
        conversationId: CONVERSATION,
        link: null,
        contact: null,
        candidates: [contact, second],
      },
    });
  });

  it('resolves only the explicitly stored id and never compares a phone to the case', async () => {
    const rows = { ...dataset(), legacy_contact_cases: [binding] };
    const { client } = fakePortal({ rows });
    const result = await loadLegacyAssociation(
      client,
      directory([{ ...contact, wa_id: '15550000999' }]),
      key,
    );
    expect(result.ok && result.value.contact?.id).toBe(CONTACT);
  });

  it('does not turn a deleted or transferred contact into an empty association', async () => {
    const { client } = fakePortal({ rows: { ...dataset(), legacy_contact_cases: [binding] } });
    expect(await loadLegacyAssociation(client, directory([]), key)).toEqual({
      ok: false,
      error: 'legacy_contact_not_found',
    });
  });

  it.each([
    { links: [{ ...binding, tenant_id: OTHER }] },
    { links: [{ ...binding, conversation_id: OTHER }] },
    { links: [binding, binding] },
  ])('rejects foreign or ambiguous link rows', async ({ links }) => {
    const { client } = fakePortal({ rows: { ...dataset(), legacy_contact_cases: links } });
    expect(await readLegacyLinks(client, TENANT, CONVERSATION)).toEqual({
      ok: false,
      error: 'invalid_data',
    });
  });

  it('rejects foreign or duplicate public contacts returned by a broken directory port', async () => {
    for (const contacts of [[{ ...contact, agent_id: OTHER }], [contact, contact]]) {
      const { client } = fakePortal({ rows: dataset() });
      expect(await loadLegacyAssociation(client, directory(contacts), key)).toEqual({
        ok: false,
        error: 'invalid_data',
      });
    }
  });

  it('refuses a non-owner before reads or writes', async () => {
    const { client, calls } = fakePortal({ rows: dataset() });
    expect(
      await submitLegacyLink(
        { client: client, directory: directory(), actor: { ...actor, role: 'inbox_operator' } },
        action,
      ),
    ).toEqual({
      ok: false,
      error: 'forbidden',
      definitive: true,
    });
    expect(calls).toHaveLength(0);
  });

  it('requires the exact case and a currently visible contact before the first POST', async () => {
    const { client, calls } = fakePortal({ rows: dataset() });
    expect(
      await submitLegacyLink({ client: client, directory: directory([]), actor: actor }, action),
    ).toEqual({
      ok: false,
      error: 'legacy_contact_not_found',
      definitive: true,
    });
    expect(posts(calls)).toHaveLength(0);
    const missing = fakePortal({ rows: { ...dataset(), conversation_status: [] } });
    expect(
      await submitLegacyLink(
        { client: missing.client, directory: directory(), actor: actor },
        action,
      ),
    ).toEqual({
      ok: false,
      error: 'not_found',
      definitive: true,
    });
    expect(posts(missing.calls)).toHaveLength(0);
  });

  it('does not silently reassign an existing link', async () => {
    const { client, calls } = fakePortal({
      rows: { ...dataset(), legacy_contact_cases: [binding] },
    });
    expect(
      await submitLegacyLink(
        {
          client: client,
          directory: directory([contact, { ...contact, id: SECOND }]),
          actor: actor,
        },
        {
          ...action,
          legacy_contact_id: SECOND,
        },
      ),
    ).toEqual({ ok: false, error: 'legacy_contact_conflict', definitive: true });
    expect(posts(calls)).toHaveLength(0);
  });

  it('posts only the explicit ids and stable action id through the existing backend endpoint', async () => {
    const { client, calls } = fakePortal({ rows: dataset() });
    await submitLegacyLink({ client: client, directory: directory(), actor: actor }, action);
    const submitted = posts(calls);
    expect(submitted).toHaveLength(1);
    expect(submitted[0]?.url.pathname).toBe('/portal/v1/actions');
    const body = submitted[0]?.init?.body;
    if (typeof body !== 'string') throw new Error('synthetic POST body is not a string');
    const parsed: unknown = JSON.parse(body);
    expect(parsed).toEqual(action);
    expect(calls.some(({ url }) => /contacts|messages|kapso/.test(url.pathname))).toBe(false);
  });

  it('a retry after a lost response preserves the body even if the contact is no longer visible', async () => {
    const receipt = {
      tenant_id: TENANT,
      conversation_id: CONVERSATION,
      action_id: ACTION,
      kind: 'link_legacy_contact',
      status: 'done',
      reason: null,
      created_by_user_id: TENANT,
      created_at: AT,
      processed_at: AT,
    };
    const { client, calls } = fakePortal({ rows: { ...dataset(), portal_actions: [receipt] } });
    const list = vi.fn((): Promise<PortalResult<readonly LegacyContact[]>> =>
      Promise.resolve({ ok: false, error: 'unavailable' }),
    );
    await submitLegacyLink({ client: client, directory: { list }, actor: actor }, action);
    expect(list).not.toHaveBeenCalled();
    expect(posts(calls)).toHaveLength(1);
    const body = posts(calls)[0]?.init?.body;
    if (typeof body !== 'string') throw new Error('synthetic retry body is not a string');
    const parsed: unknown = JSON.parse(body);
    expect(parsed).toEqual(action);
    expect(await inspectLegacyLink(client, TENANT, action)).toEqual({
      ok: true,
      value: { action_id: ACTION, status: 'done' },
    });
  });

  it('an action receipt for another kind is never displayed as a successful association', async () => {
    const receipt = {
      tenant_id: TENANT,
      conversation_id: CONVERSATION,
      action_id: ACTION,
      kind: 'pause_assistant',
      status: 'done',
      reason: null,
      created_by_user_id: TENANT,
      created_at: AT,
      processed_at: AT,
    };
    const { client } = fakePortal({ rows: { ...dataset(), portal_actions: [receipt] } });
    expect(await inspectLegacyLink(client, TENANT, action)).toEqual({
      ok: false,
      error: 'invalid_data',
    });
  });

  it('requires a human choice and confirmation; the first contact is never preselected', () => {
    const refusal = (): Promise<PortalResult<ActionAccepted>> =>
      Promise.resolve({ ok: false, error: 'unavailable' });
    const initial = {
      ok: true as const,
      value: { conversationId: CONVERSATION, link: null, contact: null, candidates: [contact] },
    };
    const html = renderToStaticMarkup(
      createElement(LegacyCaseLink, {
        conversationId: CONVERSATION,
        configured: true,
        initial,
        operations: { submit: refusal, inspect: refusal, refresh: () => Promise.resolve(initial) },
      }),
    );
    expect(html).toContain('Selecciona un contacto');
    expect(html).toContain('Confirmo que elegí el contacto correcto');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Vincular contacto elegido/);
    expect(html).not.toContain(`value="${CONTACT}" selected`);
  });
});

describe('CRM B4 · session refusal and refreshed explicit choice', () => {
  const view = {
    ok: true as const,
    value: { conversationId: CONVERSATION, link: null, contact: null, candidates: [contact] },
  };
  it.each(['session', 'mfa'] as const)(
    'a first %s refusal occurs before directory/POST and permits a new intention',
    async (error) => {
      const createDirectory = vi.fn((tenantId: string) => {
        expect(tenantId).toBe(TENANT);
        return directory();
      });
      const result = await submitLegacyLinkFromSession(
        { session: { ok: false, error }, directory: createDirectory },
        action,
      );
      expect(result).toEqual({ ok: false, error, definitive: true });
      expect(createDirectory).not.toHaveBeenCalled();
      expect(controlLocked(receiveControl({ action }, result))).toBe(false);
      // The same refusal during a retry does not prove that an earlier unanswered POST never committed.
      const uncertain = receiveControl({ action }, { ok: false, error: 'unavailable' });
      expect(controlLocked(receiveControl(uncertain, result))).toBe(true);
    },
  );
  it('a verified session delegates to the existing actor and exact tenant directory', async () => {
    const { client, calls } = fakePortal({ rows: dataset() });
    const createDirectory = vi.fn((tenantId: string) => {
      expect(tenantId).toBe(TENANT);
      return directory();
    });
    expect(
      (
        await submitLegacyLinkFromSession(
          { session: { ok: true, value: { ...actor, client } }, directory: createDirectory },
          action,
        )
      ).ok,
    ).toBe(true);
    expect(createDirectory).toHaveBeenCalledWith(TENANT);
    expect(posts(calls)).toHaveLength(1);
  });
  it('refresh preserves a still-visible choice but requires a new human confirmation', () => {
    const before = { selected: CONTACT, confirmed: true };
    expect(eligibleLegacyChoice(before, view)).toBe(true);
    expect(refreshedLegacyChoice(before, view)).toEqual({ selected: CONTACT, confirmed: false });
    expect(eligibleLegacyChoice(refreshedLegacyChoice(before, view), view)).toBe(false);
  });
  it('refresh clears a vanished choice and an unavailable directory never enables linking', () => {
    const before = { selected: SECOND, confirmed: true };
    expect(refreshedLegacyChoice(before, view)).toEqual({ selected: '', confirmed: false });
    expect(eligibleLegacyChoice(before, view)).toBe(false);
    const unavailable = { ok: false as const, error: 'unavailable' as const };
    expect(refreshedLegacyChoice({ selected: CONTACT, confirmed: true }, unavailable)).toEqual({
      selected: '',
      confirmed: false,
    });
    expect(eligibleLegacyChoice({ selected: CONTACT, confirmed: true }, unavailable)).toBe(false);
  });
  it('refreshing selection never changes the pending action body or its retry identifier', () => {
    const before = { selected: CONTACT, confirmed: true };
    const uncertain = receiveControl({ action }, { ok: false, error: 'unavailable' });
    const selection = refreshedLegacyChoice(before, {
      ...view,
      value: { ...view.value, candidates: [] },
    });
    expect(selection).toEqual({ selected: '', confirmed: false });
    expect(uncertain.action).toBe(action);
    expect(controlLocked(uncertain)).toBe(true);
    expect(action.legacy_contact_id).toBe(CONTACT);
    expect(action.action_id).toBe(ACTION);
  });
});
