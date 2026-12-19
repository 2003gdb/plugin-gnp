import { createClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import type { Database } from '@/types/database';
import {
  ACTION,
  AT,
  CONVERSATION,
  TENANT,
  fakePortal,
} from '@/lib/engine-portal/test-support/fixture';
import { contactLinks } from './client-links';
import { mexicoToday } from './carrier-status';
import { clientAge } from './client-age';

vi.mock('server-only', () => ({}));
const { PAGE_SIZE, queryClients } = await import('./clients-data');

it.each([
  { status: 403, mfa: true },
  { status: 502, mfa: false },
  { status: 401, mfa: false },
])(
  'keeps explicit links but exposes a failed case read and correct MFA recovery ($status)',
  async ({ status, mfa }) => {
    const client = fakePortal({
      rows: {
        legacy_contact_cases: [
          {
            tenant_id: TENANT,
            conversation_id: CONVERSATION,
            legacy_contact_id: TENANT,
            customer_id: null,
            linked_by_user_id: TENANT,
            linked_at: AT,
            action_id: ACTION,
          },
        ],
      },
      response: (url) =>
        url.pathname.endsWith('/conversation_status') ? Response.json({}, { status }) : undefined,
    }).client;
    const links = await contactLinks(
      { id: TENANT, wa_id: null },
      {
        tenantId: TENANT,
        role: 'agent_owner',
        actionsConfigured: true,
        client,
      },
    );
    expect(links.ids).toEqual([CONVERSATION]);
    expect(links.message).not.toBeNull();
    expect(links.mfa).toBe(mfa);
  },
);

it('gets one filtered page with its policy summaries and the agent dependents', async () => {
  const requests: URL[] = [];
  const contact = {
    id: 'client',
    name: 'Ana',
    wa_id: null,
    phone: '+525599001122',
    client_type: 'cliente',
    insurers: ['GNP'],
    lines: ['hogar'],
    birth_date: '1990-01-01',
    age: null,
  };
  const policy = {
    id: 'policy',
    insurer: 'GNP',
    line: 'vida',
    vehicle_id: null,
    cancelled: false,
    start_on: '2025-01-01',
    end_on: '2100-01-01',
    policy_number: '23',
    payment_frequency: 'ANUAL',
    cancel_ot: '123',
    cancel_date: null,
  };
  const fetcher: typeof fetch = (input) => {
    const url = new URL(input instanceof Request ? input.url : input);
    requests.push(url);
    // The agent's relatives marked as economic dependents, read alongside the page.
    if (url.searchParams.has('group_main_id'))
      return Promise.resolve(
        Response.json([{ group_main_id: '0' }, { group_main_id: '0' }, { group_main_id: '7' }]),
      );
    const data = Array.from({ length: PAGE_SIZE + 1 }, (_, i) => ({
      ...contact,
      id: String(i),
      policy_people:
        i === 0
          ? [
              { policies: policy },
              {
                policies: {
                  ...policy,
                  id: 'auto-policy',
                  line: null,
                  vehicle_id: 'vehicle',
                  policy_number: '24',
                  end_on: '2025-12-31',
                },
              },
            ]
          : [],
    }));
    return Promise.resolve(Response.json(data));
  };
  const db = createClient<Database>('https://crm.test', 'test-key', {
    global: { fetch: fetcher },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const page = await queryClients(db, 'agent', {
    query: { type: 'cliente', insurer: 'GNP', q: '', attention: null, line: 'vida' },
    offset: PAGE_SIZE,
  });
  expect(requests.map((url) => url.pathname)).toEqual(['/rest/v1/contacts', '/rest/v1/contacts']);
  const dependents = requests.find((url) => url.searchParams.has('economic_dependent'));
  const request = requests.find((url) => !url.searchParams.has('economic_dependent'));
  expect(dependents?.searchParams.get('economic_dependent')).toBe('eq.true');
  expect(dependents?.searchParams.get('agent_id')).toBe('eq.agent');
  if (request === undefined) throw new Error('Missing contacts request');
  const params = request.searchParams;
  expect(params.get('agent_id')).toBe('eq.agent');
  expect(params.get('direct_contact')).toBe('eq.true');
  expect(params.get('client_type')).toBe('eq.cliente');
  expect(params.get('insurers')).toBe('cs.{GNP}');
  expect(params.get('matching_line.role')).toBe('eq.contratante');
  expect(params.get('matching_line.policies.line')).toBe('eq.vida');
  expect(params.get('offset')).toBe(String(PAGE_SIZE));
  // Most complete first, then newest (owner, 2026-12-19).
  expect(params.get('order')).toBe('completeness.desc,created_at.desc,id.desc');
  expect(params.get('policy_people.role')).toBe('eq.contratante');
  expect(params.get('select')).not.toContain('quotes');
  expect(params.get('select')).toContain('phone');
  expect(params.get('select')).toContain('birth_date');
  expect(params.get('select')).toContain('income_range');
  expect(page.rows.map((r) => r.dependents).slice(0, 2)).toEqual([2, 0]);
  expect(page.rows[7]?.dependents).toBe(1);
  expect(page.rows[0]?.age).toBe(clientAge({ birth_date: '1990-01-01', age: null }, mexicoToday()));
  expect(page.rows[0]).not.toHaveProperty('birth_date');
  expect(page.more).toBe(true);
  expect(page.rows).toHaveLength(PAGE_SIZE);
  expect(page.rows[0]).toMatchObject({
    phone: '+525599001122',
    lines: ['autos', 'vida'],
    policy: { number: '23', possibleCancellation: true, more: 0 },
  });
  expect(page.rows[1]).toMatchObject({ policy: null, lines: [] });
});

/** One agent with three clients; `exact` are the ids the serie, placas or póliza search finds. */
function searchFixture(exact: string[] = []) {
  const requests: URL[] = [];
  const texts = [
    { id: 'maria', search_text: 'maria lopez' },
    { id: 'mario', search_text: 'mario lopez' },
    { id: 'juan', search_text: 'juan perez' },
  ];
  const db = createClient<Database>('https://crm.test', 'test-key', {
    global: {
      fetch: (input) => {
        const url = new URL(input instanceof Request ? input.url : input);
        requests.push(url);
        if (url.pathname.endsWith('/agent_portfolio_matches'))
          return Promise.resolve(Response.json(exact));
        if (url.searchParams.has('group_main_id')) return Promise.resolve(Response.json([]));
        const ids = url.searchParams.get('id');
        if (ids === null) return Promise.resolve(Response.json(texts)); // the light scan
        // The database answers in its own order, not the ranking's.
        const rows = ids
          .slice('in.('.length, -1)
          .split(',')
          .reverse()
          .map((id) => ({
            id,
            name: id,
            wa_id: null,
            client_type: 'cliente',
            insurers: [],
            policy_people: [],
          }));
        return Promise.resolve(Response.json(rows));
      },
    },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const search = (q: string) =>
    queryClients(db, 'owner-agent', {
      query: { type: 'cliente', insurer: null, q, attention: null },
      offset: 0,
    });
  return { search, requests };
}

describe('searching clients', () => {
  it('finds names despite typos and lists the closest first', async () => {
    const { search, requests } = searchFixture();
    const page = await search('mario lopes');
    expect(page.rows.map((r) => r.id)).toEqual(['mario', 'maria']);
    expect(page.more).toBe(false);
    const read = requests.find((url) => url.searchParams.get('id') !== null);
    expect(read?.searchParams.get('id')).toBe('in.(mario,maria)');
    expect(read?.searchParams.get('agent_id')).toBe('eq.owner-agent');
    expect(read?.searchParams.get('client_type')).toBe('eq.cliente');
  });

  it('puts clients found by serie, placas or póliza first', async () => {
    const { search } = searchFixture(['juan']);
    const page = await search('mario');
    expect(page.rows.map((r) => r.id)).toEqual(['juan', 'mario', 'maria']);
  });

  it('reads no clients when nothing is close', async () => {
    const { search, requests } = searchFixture();
    expect(await search('zzzzzz')).toEqual({ rows: [], more: false });
    expect(requests.some((url) => url.searchParams.get('id') !== null)).toBe(false);
  });
});

it('filters by estado across all contacts and sorts por_renovar by global urgency', async () => {
  const today = new Date();
  const inDays = (days: number): string => {
    const d = new Date(today);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  };
  const makeRow = (id: string, name: string, endOn: string | null) => ({
    id,
    name,
    wa_id: null,
    client_type: 'cliente',
    insurers: ['GNP'],
    policy_people:
      endOn === null
        ? []
        : [
            {
              policies: {
                insurer: 'GNP',
                cancelled: false,
                start_on: '2025-01-01',
                end_on: endOn,
                policy_number: `000010000000${id}`,
                previous_policy_number: null,
                renewal_policy_number: null,
                payment_frequency: 'ANUAL',
                cancel_ot: null,
                cancel_date: null,
              },
            },
          ],
  });
  const rows = [
    makeRow('01', 'Cliente Bien', inDays(120)),
    makeRow('02', 'Cliente Sin Datos', null),
    makeRow('03', 'Renueva En 20d', inDays(20)),
    makeRow('04', 'Renueva En 3d', inDays(3)),
  ];
  const db = createClient<Database>('https://crm.test', 'test-key', {
    global: { fetch: () => Promise.resolve(Response.json(rows)) },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const page = await queryClients(db, 'agent', {
    query: { type: null, insurer: null, q: '', attention: null, estado: 'por_renovar' },
    offset: 0,
  });
  expect(page.more).toBe(false);
  expect(page.rows.map((r) => r.name)).toEqual(['Renueva En 3d', 'Renueva En 20d']);
  expect(page.rows.every((r) => r.portfolioState === 'por_renovar')).toBe(true);
});
