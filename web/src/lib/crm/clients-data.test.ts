import { createClient } from '@supabase/supabase-js';
import { expect, it, vi } from 'vitest';
import type { Database } from '@/types/database';

vi.mock('server-only', () => ({}));
const { PAGE_SIZE, queryClients } = await import('./clients-data');

it('gets one filtered page and its policy and quote summaries in a single round trip', async () => {
  const requests: URL[] = [];
  const contact = {
    id: 'client',
    name: 'Ana',
    wa_id: null,
    client_type: 'cliente',
    insurers: ['GNP'],
  };
  const policy = {
    id: 'policy',
    insurer: 'GNP',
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
    const data = Array.from({ length: PAGE_SIZE + 1 }, (_, i) => ({
      ...contact,
      id: String(i),
      policy_people: i === 0 ? [{ policies: policy }] : [],
      quotes: i === 0 ? [{ status: 'cotizada' }] : [],
    }));
    return Promise.resolve(Response.json(data));
  };
  const db = createClient<Database>('https://crm.test', 'test-key', {
    global: { fetch: fetcher },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const page = await queryClients(db, 'agent', {
    query: { type: 'cliente', insurer: 'GNP', q: '', attention: null },
    offset: PAGE_SIZE,
  });
  expect(requests.map((url) => url.pathname)).toEqual(['/rest/v1/contacts']);
  const [request] = requests;
  if (request === undefined) throw new Error('Missing contacts request');
  const params = request.searchParams;
  expect(params.get('agent_id')).toBe('eq.agent');
  expect(params.get('direct_contact')).toBe('eq.true');
  expect(params.get('client_type')).toBe('eq.cliente');
  expect(params.get('insurers')).toBe('cs.{GNP}');
  expect(params.get('offset')).toBe(String(PAGE_SIZE));
  expect(params.get('policy_people.role')).toBe('eq.contratante');
  expect(params.get('quotes.status')).toBe('in.(cotizando,cotizada)');
  expect(params.get('quotes.order')).toBe('created_at.desc,id.desc');
  expect(params.get('quotes.limit')).toBe('1');
  expect(page.more).toBe(true);
  expect(page.rows).toHaveLength(PAGE_SIZE);
  expect(page.rows[0]).toMatchObject({
    quoteStatus: 'cotizada',
    policy: { number: '23', possibleCancellation: true, more: 0 },
  });
  expect(page.rows[1]).toMatchObject({ quoteStatus: null, policy: null });
});
