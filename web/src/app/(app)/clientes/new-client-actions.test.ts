import { createClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExistingQuery, NewClientDraft } from '@/lib/crm/new-client';
import { logger } from '@/platform/logger';
import type { Database } from '@/types/database';
import {
  cleanupUploadedDocumentsAction,
  createClientAction,
  findExistingClientsAction,
  findIntakeClientsAction,
  prepareDocumentUploadsAction,
  searchIntakeClientsAction,
} from './new-client-actions';

const boundary = vi.hoisted(() => ({ actor: vi.fn(), service: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/crm/portfolio-actor', () => ({ actorFor: boundary.actor }));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: boundary.service }));

const AGENT = '20000000-0000-4000-8000-000000000001';
const CLIENT = '20000000-0000-4000-8000-000000000002';
// Synthetic personal data: none of it may reach a log line.
const PII = {
  curp: 'GOMA900215MDFRRN09',
  rfc: 'GOMA900215XY1',
  fullName: 'Ana Sintética Gómez',
  number: '5512345678',
  policy: 'POL-SINT-77',
};

type Reply = { rows: unknown } | { error: string };
type Replies = Partial<Record<string, Reply>>;

/** Which lookup a request is, by the column it filters on. */
function checkOf(url: URL): string {
  if (url.pathname.includes('/rpc/')) return 'rpc';
  const columns = [
    'curp',
    'rfc',
    'phone',
    'wa_id',
    'name',
    'policy_people.policies.policy_number',
    'search_text',
  ];
  return columns.find((column) => url.searchParams.has(column)) ?? 'unknown';
}

function fixture(replies: Replies = {}) {
  const calls: URL[] = [];
  const db = createClient<Database>('https://crm.test', 'synthetic-key', {
    global: {
      fetch: (input) => {
        const url = new URL(input instanceof Request ? input.url : input);
        calls.push(url);
        const reply = replies[checkOf(url)] ?? { rows: [] };
        return Promise.resolve(
          'error' in reply
            ? Response.json({ code: reply.error, message: 'synthetic' }, { status: 400 })
            : Response.json(reply.rows),
        );
      },
    },
  });
  boundary.service.mockReturnValue(db);
  const param = (check: string, key: string): string | null =>
    calls.find((url) => checkOf(url) === check)?.searchParams.get(key) ?? null;
  return { calls, param };
}

const query: ExistingQuery = {
  curp: PII.curp,
  rfc: PII.rfc,
  phone: { countryCode: '52', number: PII.number },
  policyNumbers: [PII.policy, ' '],
  fullName: PII.fullName,
};
const row = (n: number) => ({ id: `client-${String(n)}`, name: `Cliente ${String(n)}` });

const logged: unknown[] = [];
beforeEach(() => {
  logged.length = 0;
  boundary.actor.mockReset().mockResolvedValue({ agent: AGENT, actor: AGENT });
  for (const level of ['info', 'warn', 'error'] as const)
    vi.spyOn(logger, level).mockImplementation((...args) => {
      logged.push(args);
    });
});
afterEach(() => {
  vi.restoreAllMocks();
  const text = JSON.stringify(logged);
  for (const value of [...Object.values(PII), '525512345678']) expect(text).not.toContain(value);
});

describe('findExistingClientsAction', () => {
  it('returns nothing without an agent or with input outside the schema, and never queries', async () => {
    const { calls } = fixture();
    boundary.actor.mockResolvedValueOnce(null);
    expect(await findExistingClientsAction(query)).toEqual([]);
    expect(await findExistingClientsAction({ ...query, curp: 'X'.repeat(19) })).toEqual([]);
    expect(await findExistingClientsAction({ ...query, policyNumbers: ['X'.repeat(41)] })).toEqual(
      [],
    );
    expect(calls).toEqual([]);
  });

  it('keeps the first reason for each client and returns at most three', async () => {
    fixture({
      curp: { rows: [row(1)] },
      rfc: { rows: [row(1), row(2)] },
      phone: { rows: [row(3)] },
      'policy_people.policies.policy_number': { rows: [row(4)] },
    });
    expect(await findExistingClientsAction(query)).toEqual([
      { ...row(1), reason: 'Misma CURP' },
      { ...row(2), reason: 'Mismo RFC' },
      { ...row(3), reason: 'Mismo teléfono' },
    ]);
  });

  it('returns only id, name and reason from the policy lookup, in one request', async () => {
    const { calls, param } = fixture({
      'policy_people.policies.policy_number': {
        rows: [{ ...row(5), policy_people: [{ policies: { policy_number: PII.policy } }] }],
      },
    });
    expect(await findExistingClientsAction(query)).toEqual([{ ...row(5), reason: 'Misma póliza' }]);
    expect(calls.filter((url) => !url.pathname.endsWith('/contacts'))).toEqual([]);
    expect(
      param('policy_people.policies.policy_number', 'policy_people.policies.policy_number'),
    ).toBe(`in.(${PII.policy})`);
    expect(param('policy_people.policies.policy_number', 'agent_id')).toBe(`eq.${AGENT}`);
  });

  it('escapes % _ and \\ and drops the * wildcard in RFC and name patterns', async () => {
    const { param } = fixture();
    await findExistingClientsAction({ ...query, rfc: 'go*_%a90021', fullName: 'Ana* 50%_\\ Ruiz' });
    expect(param('rfc', 'rfc')).toBe('ilike.GO\\_\\%A90021%');
    expect(param('name', 'name')).toBe('ilike.Ana 50\\%\\_\\\\ Ruiz');
  });

  it('does not run a name or RFC lookup that would match everyone', async () => {
    const { calls } = fixture();
    await findExistingClientsAction({
      ...query,
      curp: '',
      rfc: '**********',
      fullName: '* *',
      policyNumbers: [],
      phone: { countryCode: '52', number: '' },
    });
    expect(calls).toEqual([]);
  });

  it('matches the phone as E.164 and as the 10 digits an Excel import stores', async () => {
    const { param } = fixture();
    await findExistingClientsAction(query);
    expect(param('phone', 'phone')).toBe(`in.(+52${PII.number},${PII.number})`);
    expect(param('wa_id', 'wa_id')).toBe(`eq.52${PII.number}`);
  });

  it('logs a failed lookup by check and code only, and still returns the others', async () => {
    fixture({ phone: { error: 'XX000' }, name: { rows: [row(6)] } });
    expect(await findExistingClientsAction(query)).toEqual([{ ...row(6), reason: 'Mismo nombre' }]);
    expect(logged).toEqual([['client_lookup_failed', { check: 'phone', code: 'XX000' }]]);
  });
});
describe('findIntakeClientsAction', () => {
  it('identifies the policyholder on a new policy despite accents and surname order', async () => {
    const { param } = fixture({
      search_text: {
        rows: [
          { id: CLIENT, name: 'Gómez Ana Sintética' },
          { ...row(2), name: 'Ana Paula Gómez' },
        ],
      },
    });
    expect(await findIntakeClientsAction(query)).toEqual({
      clients: [{ id: CLIENT, name: 'Gómez Ana Sintética', reason: 'Mismo nombre' }],
      incomplete: false,
    });
    expect(param('rfc', 'rfc')).toBe(`ilike.${PII.rfc}`);
  });
  it('limits policy-number matches to holders in the identified insurer and reports incomplete lookups', async () => {
    const { param } = fixture({
      phone: { error: 'XX000' },
      'policy_people.policies.policy_number': {
        rows: [
          { ...row(1), policy_people: [{ policies: { insurer: 'GNP' } }] },
          { ...row(2), policy_people: [{ policies: { insurer: 'QUALITAS' } }] },
        ],
      },
    });
    expect(await findIntakeClientsAction({ ...query, policyInsurer: 'Quálitas' })).toEqual({
      clients: [{ ...row(2), reason: 'Misma póliza' }],
      incomplete: true,
    });
    expect(param('policy_people.policies.policy_number', 'policy_people.role')).toBe(
      'eq.contratante',
    );
  });
});
const draft: NewClientDraft = {
  person: { first_names: 'Ana', last_name_1: 'Sintética', curp: PII.curp, rfc: PII.rfc },
  phone: { countryCode: '52', number: PII.number },
  policies: [{ fields: { line: 'autos', insurer: 'GNP', policy_number: PII.policy }, vehicle: {} }],
};

describe('createClientAction', () => {
  it('refuses without an agent and rejects a draft outside the schema', async () => {
    const { calls } = fixture();
    boundary.actor.mockResolvedValueOnce(null);
    expect(await createClientAction(draft)).toEqual({
      ok: false,
      error: 'No tienes permiso para agregar clientes.',
    });
    expect(await createClientAction({ ...draft, person: 'x' })).toEqual({
      ok: false,
      error: 'Datos no válidos.',
    });
    expect(calls).toEqual([]);
  });

  it('stops more than three cars before calling the database', async () => {
    const { calls } = fixture();
    const car = { fields: { line: 'autos', insurer: 'GNP' }, vehicle: { brand: 'Marca' } };
    expect(await createClientAction({ ...draft, policies: [car, car, car, car] })).toEqual({
      ok: false,
      error: 'Máximo 3 carros por alta.',
    });
    expect(calls).toEqual([]);
  });

  it.each([
    ['23514', 'Revisa los datos marcados.'],
    ['22023', 'Revisa los datos: falta un dato obligatorio o se excedió el límite permitido.'],
    ['40001', 'Los datos cambiaron mientras revisabas. Cierra y vuelve a abrir la ficha.'],
    ['P0001', 'Ese cliente ya no está en tu lista. Búscalo de nuevo.'],
    ['P0002', 'Un auto o póliza de la ficha cambió. Cierra y vuelve a intentarlo.'],
    ['57014', 'No se pudo guardar. Intenta de nuevo.'],
  ])('maps database error %s to words the agent understands', async (code, error) => {
    fixture({ rpc: { error: code } });
    expect(await createClientAction(draft)).toEqual({ ok: false, error });
    expect(logged).toEqual([['client_create_failed', { code }]]);
  });

  it('saves the draft and logs ids only', async () => {
    fixture({ rpc: { rows: CLIENT } });
    expect(await createClientAction(draft)).toEqual({ ok: true, id: CLIENT });
    expect(logged).toEqual([
      ['client_created', { agent: AGENT, actor: AGENT, completed: false, documents: 0 }],
    ]);
  });

  it('uses the same confirmation key on retry and signals when bytes must be sent again', async () => {
    const rpc = vi
      .fn()
      .mockResolvedValueOnce({ data: null, error: { code: 'CD404' } })
      .mockResolvedValueOnce({ data: CLIENT, error: null });
    boundary.service.mockReturnValue({ rpc });
    expect(await createClientAction(draft, undefined, CLIENT)).toMatchObject({
      ok: false,
      retryUpload: true,
    });
    expect(await createClientAction(draft, undefined, CLIENT)).toEqual({ ok: true, id: CLIENT });
    expect(rpc.mock.calls[0]).toEqual(rpc.mock.calls[1]);
    expect(rpc.mock.calls[0]?.[1]).toMatchObject({ p_input: { request_id: CLIENT } });
  });

  it('rejects foreign paths and retains originals when a confirmation fails', async () => {
    const otherAgent = '20000000-0000-4000-8000-000000000099';
    const fileId = '20000000-0000-4000-8000-000000000008';
    const remove = vi.fn().mockResolvedValue({ data: [], error: null });
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { code: '40001' } });
    boundary.service.mockReturnValue({
      rpc,
      storage: { from: () => ({ remove }) },
    });

    const bad = await createClientAction({
      ...draft,
      documents: [
        {
          kind: 'ine',
          path: `${otherAgent}/${fileId}.jpg`,
          name: 'ine.jpg',
          mime: 'image/jpeg',
          size: 512,
        },
      ],
    });
    expect(bad).toEqual({ ok: false, error: 'Los documentos no corresponden a tu cuenta.' });
    expect(rpc).not.toHaveBeenCalled();

    const ownPath = `${AGENT}/${fileId}.jpg`;
    const failed = await createClientAction({
      ...draft,
      documents: [{ kind: 'ine', path: ownPath, name: 'ine.jpg', mime: 'image/jpeg', size: 512 }],
    });
    expect(failed.ok).toBe(false);
    expect(remove).not.toHaveBeenCalled();
  });
});

describe('document upload preparation and cleanup', () => {
  it('issues signed upload tokens inside the agent folder and ignores foreign paths on cleanup', async () => {
    const createSignedUploadUrl = vi
      .fn()
      .mockImplementation((path: string) =>
        Promise.resolve({ data: { path, token: 'tok-1' }, error: null }),
      );
    const remove = vi.fn().mockResolvedValue({ data: [], error: null });
    const rpc = vi
      .fn()
      .mockImplementation((_name: string, args: { p_paths: string[] }) =>
        Promise.resolve({ data: args.p_paths, error: null }),
      );
    boundary.service.mockReturnValue({
      rpc,
      storage: { from: () => ({ createSignedUploadUrl, remove }) },
    });

    const res = await prepareDocumentUploadsAction([
      { kind: 'tarjeta', name: 'tarjeta.jpg', mime: 'image/jpeg', size: 1024 },
    ]);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.uploads).toHaveLength(1);
      expect(res.uploads[0]?.path).toMatch(new RegExp(`^${AGENT}/.*\\.jpg$`));
      expect(res.uploads[0]?.token).toBe('tok-1');
    }

    const ownPath = `${AGENT}/20000000-0000-4000-8000-000000000007.pdf`;
    await cleanupUploadedDocumentsAction([ownPath, 'other/path.pdf']);
    expect(rpc).toHaveBeenCalledWith('claim_discarded_client_uploads', {
      p_agent: AGENT,
      p_paths: [ownPath],
    });
    expect(remove).toHaveBeenCalledWith([ownPath]);
  });

  it('never deletes paths already attached to a client record', async () => {
    const remove = vi.fn();
    boundary.service.mockReturnValue({
      rpc: vi.fn().mockResolvedValue({ data: [], error: null }),
      storage: { from: () => ({ remove }) },
    });
    await cleanupUploadedDocumentsAction([`${AGENT}/20000000-0000-4000-8000-000000000007.pdf`]);
    expect(remove).not.toHaveBeenCalled();
  });
});

describe('searchIntakeClientsAction', () => {
  it('finds clients with fuzzy, accent-insensitive search and returns RFC/phone details', async () => {
    fixture({
      unknown: {
        rows: [
          {
            id: 'c-1',
            name: 'José Carlos García López',
            search_text: 'jose carlos garcia lopez 525512345678 galj850101ab1',
            phone: '+525512345678',
            rfc: 'GALJ850101AB1',
          },
          {
            id: 'c-2',
            name: 'María Pérez',
            search_text: 'maria perez',
            phone: null,
            rfc: null,
          },
        ],
      },
    });
    const res = await searchIntakeClientsAction({ q: 'jose garcia' });
    expect(res).toEqual({
      ok: true,
      clients: [{ id: 'c-1', name: 'José Carlos García López', reason: 'GALJ850101AB1 · +525512345678' }],
    });
  });

  it('reports failure explicitly instead of masking database errors as empty results', async () => {
    fixture({ unknown: { error: '42501' } });
    expect(await searchIntakeClientsAction({ q: 'maria' })).toEqual({ ok: false });
  });
});
