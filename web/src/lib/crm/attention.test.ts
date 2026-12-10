import { createClient } from '@supabase/supabase-js';
import { conversationStatusRowSchema } from '@insurance-agent-platform/contracts';
import { describe, expect, it, vi } from 'vitest';
import type { Database } from '@/types/database';
import type { PortalSession } from '@/lib/engine-portal/server';
import { fakePortal, fixtureRows, TENANT } from '@/lib/engine-portal/test-support/fixture';
import { loadAttention } from './attention';

vi.mock('server-only', () => ({}));

const BASE = conversationStatusRowSchema.parse(fixtureRows().conversation_status?.[0]);
const ids = [
  '0193b2c4-0000-7000-8000-000000009001',
  '0193b2c4-0000-7000-8000-000000009002',
  '0193b2c4-0000-7000-8000-000000009003',
  '0193b2c4-0000-7000-8000-000000009004',
] as const;
const CONTACT = '0193b2c4-0000-7000-8000-000000009099';

function cases() {
  return [
    {
      ...BASE,
      conversation_id: ids[0],
      customer_whatsapp: '+525512340001',
      consent_refused: true,
      crm_stage: 'requiere_agente',
      situation: 'ended',
      last_customer_message_at: '2026-12-03T01:00:00Z',
    },
    {
      ...BASE,
      conversation_id: ids[1],
      customer_whatsapp: null,
      consent_pending: true,
      crm_stage: 'requiere_agente',
      last_customer_message_at: '2026-12-03T02:00:00Z',
    },
    {
      ...BASE,
      conversation_id: ids[2],
      customer_whatsapp: '+525512340003',
      crm_stage: 'listo',
      last_customer_message_at: '2026-12-03T03:00:00Z',
    },
    {
      ...BASE,
      conversation_id: ids[3],
      customer_whatsapp: '+525512340004',
      crm_stage: 'en_proceso',
      situation: 'paused',
      last_customer_message_at: '2026-12-03T04:00:00Z',
    },
  ].map((row) => conversationStatusRowSchema.parse(row));
}

function database(contacts: readonly object[] = [], credential = 'synthetic-publishable') {
  const requests: { method: string; url: URL }[] = [];
  const fetcher: typeof fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
    requests.push({ method, url });
    if (method !== 'GET') throw new Error('a list read attempted a mutation');
    return Promise.resolve(Response.json(contacts));
  };
  const db = createClient<Database>('https://crm.test', credential, {
    global: { fetch: fetcher },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return { db, requests };
}

function session(rows: readonly object[] = cases()): PortalSession {
  return {
    tenantId: TENANT,
    role: 'agent_owner',
    actionsConfigured: true,
    client: fakePortal({ rows: { conversation_status: rows } }).client,
  };
}

describe('attention is a read; canonical cases do not become contacts', () => {
  it.each(['synthetic-publishable', 'synthetic-service'])(
    'keeps refusal, pending consent and missing phones visible with zero writes (%s)',
    async (credential) => {
      const { db, requests } = database([], credential);
      const result = await loadAttention({
        db,
        agentId: TENANT,
        session: { ok: true, value: session() },
        filter: 'todas',
      });
      expect(result.rows.map((row) => row.id)).toEqual(ids.map((id) => `case:${id}`));
      expect(result.counts).toEqual({ te_busca: 2, cotizar: 1, pausa: 1 });
      expect(result.info[`case:${ids[1]}`]?.conversationId).toBe(ids[1]);
      expect(result.rows.every((row) => row.name === 'Conversación de WhatsApp')).toBe(true);
      expect(requests).toHaveLength(1);
      expect(requests.every(({ method }) => method === 'GET')).toBe(true);
      expect(requests[0]?.url.searchParams.get('agent_id')).toBe(`eq.${TENANT}`);
    },
  );

  it('retains counts and chronological order while filtering the human queue', async () => {
    const { db } = database();
    const result = await loadAttention({
      db,
      agentId: TENANT,
      session: { ok: true, value: session() },
      filter: 'te_busca',
    });
    expect(result.rows.map((row) => row.id)).toEqual(ids.slice(0, 2).map((id) => `case:${id}`));
    expect(result.counts).toEqual({ te_busca: 2, cotizar: 1, pausa: 1 });
  });

  it('suggests an existing contact only for one exact international phone and never chooses a duplicate', async () => {
    const contact = {
      id: CONTACT,
      name: 'Contacto existente',
      wa_id: '+525512340003',
      client_type: 'cliente',
      insurers: [],
    };
    const { db } = database([contact]);
    const one = await loadAttention({
      db,
      agentId: TENANT,
      session: { ok: true, value: session() },
      filter: 'todas',
    });
    expect(one.rows[2]?.id).toBe(CONTACT);
    expect(one.info[CONTACT]?.conversationId).toBeUndefined();
    const duplicateContact = { ...contact, id: 'another', wa_id: '525512340003' };
    for (const contacts of [
      [contact, duplicateContact],
      [duplicateContact, contact],
      [{ ...contact, wa_id: '5215512340003' }],
    ]) {
      const duplicate = database(contacts);
      const result = await loadAttention({
        db: duplicate.db,
        agentId: TENANT,
        session: { ok: true, value: session() },
        filter: 'todas',
      });
      expect(result.rows[2]?.id).toBe(`case:${ids[2]}`);
      expect(duplicate.requests.every(({ method }) => method === 'GET')).toBe(true);
    }
  });

  it('reports an MFA failure instead of declaring an empty queue, without any database call', async () => {
    const { db, requests } = database();
    expect(
      await loadAttention({
        db,
        agentId: TENANT,
        session: { ok: false, error: 'mfa' },
        filter: 'todas',
      }),
    ).toMatchObject({ issue: 'mfa', rows: [] });
    expect(requests).toEqual([]);
  });

  it('treats a session without the second factor as a state, not an error (2FA paused)', async () => {
    const { db } = database();
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const noMfa: PortalSession = {
      ...session(),
      client: { ...session().client, read: () => Promise.resolve({ ok: false, error: 'mfa' }) },
    };
    const result = await loadAttention({
      db,
      agentId: TENANT,
      session: { ok: true, value: noMfa },
      filter: 'todas',
    });
    expect(result).toMatchObject({ issue: 'mfa', rows: [] });
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it('degrades cleanly without issue or engine/database calls for CRM-only agents (hasBotEngine: false)', async () => {
    const { db, requests } = database();
    const result = await loadAttention({
      db,
      agentId: TENANT,
      session: { ok: false, error: 'forbidden' },
      filter: 'todas',
      hasBotEngine: false,
    });
    expect(result).toEqual({
      counts: { te_busca: 0, cotizar: 0, pausa: 0 },
      rows: [],
      info: {},
    });
    expect(result.issue).toBeUndefined();
    expect(requests).toEqual([]);
  });
});
