import { createClient } from '@supabase/supabase-js';
import { expect, expectTypeOf, it, vi } from 'vitest';
import type { Database } from '@/types/database';
import { nullableRpc } from './nullable-rpc';
import type { NullableRpcArgs, NullableRpcName } from './nullable-rpc';

vi.mock('server-only', () => ({}));

const AGENT = '10000000-0000-4000-8000-000000000001';
const ACTOR = '10000000-0000-4000-8000-000000000002';
const CONTACT = '10000000-0000-4000-8000-000000000003';

it('keeps the supported RPC names, actor, tenant, offset and ordinary CAS arguments strict', () => {
  expectTypeOf<NullableRpcName>().toEqualTypeOf<
    'set_group' | 'portfolio_add' | 'quote_add' | 'admin_portal_read' | 'toggle_client_followup'
  >();
  expectTypeOf<'edit_portfolio_field'>().not.toExtend<NullableRpcName>();
  expectTypeOf<NullableRpcArgs<'set_group'>['p_main']>().toEqualTypeOf<string | null>();
  expectTypeOf<NullableRpcArgs<'set_group'>['p_actor']>().toEqualTypeOf<string>();
  expectTypeOf<NullableRpcArgs<'set_group'>['p_agent']>().toEqualTypeOf<string>();
  expectTypeOf<NullableRpcArgs<'portfolio_add'>['p_contact']>().toEqualTypeOf<string>();
  expectTypeOf<NullableRpcArgs<'admin_portal_read'>['p_offset']>().toEqualTypeOf<number>();
  expectTypeOf<
    Database['public']['Functions']['edit_portfolio_field']['Args']['p_expected']
  >().toEqualTypeOf<string>();
  expectTypeOf<null>().not.toExtend<NullableRpcArgs<'set_group'>['p_actor']>();
  expectTypeOf<null>().not.toExtend<NullableRpcArgs<'portfolio_add'>['p_contact']>();
});

it('sends all five NULL keys literally with the same client, builder and audited actor arguments', async () => {
  const calls: { path: string; body: unknown; authorization: string | null }[] = [];
  const db = createClient<Database>('https://crm.test', 'synthetic-key', {
    global: {
      headers: { Authorization: 'Bearer synthetic-authorized-service' },
      fetch: (input, init) => {
        const url = new URL(input instanceof Request ? input.url : input);
        const body: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : null;
        calls.push({
          path: url.pathname,
          body,
          authorization: new Headers(init?.headers).get('Authorization'),
        });
        return Promise.resolve(Response.json(CONTACT));
      },
    },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const group = {
    p_agent: AGENT,
    p_actor: ACTOR,
    p_op: 'remove',
    p_contact: CONTACT,
    p_main: null,
  };
  const builder = nullableRpc(db, 'set_group', group);
  expect(builder.abortSignal(new AbortController().signal)).toBe(builder);
  await builder;
  const add = {
    p_agent: AGENT,
    p_actor: ACTOR,
    p_kind: 'person',
    p_fields: { name: 'Empresa de prueba' },
    p_contact: CONTACT,
    p_vehicle: null,
  };
  await nullableRpc(db, 'portfolio_add', add);
  const quote = { p_agent: AGENT, p_actor: ACTOR, p_contact: CONTACT, p_vehicle: null };
  await nullableRpc(db, 'quote_add', quote);
  const read = {
    p_tenant: AGENT,
    p_view: 'conversation_status',
    p_conversation: null,
    p_action: null,
    p_offset: 0,
  };
  await nullableRpc(db, 'admin_portal_read', read);
  expect(calls.map(({ path }) => path)).toEqual([
    '/rest/v1/rpc/set_group',
    '/rest/v1/rpc/portfolio_add',
    '/rest/v1/rpc/quote_add',
    '/rest/v1/rpc/admin_portal_read',
  ]);
  expect(calls.map(({ body }) => body)).toEqual([group, add, quote, read]);
  expect(calls.map(({ authorization }) => authorization)).toEqual(
    Array.from({ length: 4 }, () => 'Bearer synthetic-authorized-service'),
  );
});

it('keeps SDK errors and status intact, with no retry or nullable sentinel transformation', async () => {
  let calls = 0;
  const error = { code: '42501', message: 'synthetic denied', details: '', hint: '' };
  const db = createClient<Database>('https://crm.test', 'synthetic-key', {
    global: {
      fetch: () => {
        calls++;
        return Promise.resolve(Response.json(error, { status: 403 }));
      },
    },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  expect(
    await nullableRpc(db, 'quote_add', {
      p_agent: AGENT,
      p_actor: ACTOR,
      p_contact: CONTACT,
      p_vehicle: null,
    }),
  ).toMatchObject({ data: null, error, status: 403 });
  expect(calls).toBe(1);
});
