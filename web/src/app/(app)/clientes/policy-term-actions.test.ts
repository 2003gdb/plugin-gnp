import { beforeEach, expect, it, vi } from 'vitest';
import type * as Admins from '@/lib/admin/admins';
import { confirmPolicyTermAction } from './policy-term-actions';

const boundary = vi.hoisted(() => ({
  currentAdmin: vi.fn(),
  enginePortalSession: vi.fn(),
  revalidatePath: vi.fn(),
  readCrmSession: vi.fn(),
  service: vi.fn(),
  rpc: vi.fn(),
  logError: vi.fn(),
}));
vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: boundary.revalidatePath }));
vi.mock('@/lib/admin/admins', async (actual) => ({
  ...(await actual<typeof Admins>()),
  currentAdmin: boundary.currentAdmin,
}));
vi.mock('@/lib/crm/agenda-session', () => ({ readCrmSession: boundary.readCrmSession }));
vi.mock('@/lib/engine-portal/server', () => ({
  enginePortalSession: boundary.enginePortalSession,
}));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: boundary.service }));
vi.mock('@/platform/logger', () => ({ logger: { error: boundary.logError } }));

const AGENT = 'c0000000-0000-4000-8000-000000000001';
const ADMIN = 'c0000000-0000-4000-8000-000000000002';
const OTHER = 'c0000000-0000-4000-8000-000000000003';
const POLICY = 'c0000000-0000-4000-8000-000000000004';
const CONFIRMATION = 'c0000000-0000-4000-8000-000000000005';
const CONVERSATION = 'c0000000-0000-4000-8000-000000000006';
const STAMP = '2026-12-08T16:00:00.483729+00:00';
const REVIEW = {
  policyId: POLICY,
  expectedUpdatedAt: STAMP,
  evidenceRef: '  Carátula de emisión SIM-001  ',
};

function submit(input: Record<string, string> | null) {
  if (input === null) return confirmPolicyTermAction(null);
  const form = new FormData();
  for (const [field, value] of Object.entries(input)) form.set(field, value);
  return confirmPolicyTermAction(form);
}

beforeEach(() => {
  vi.resetAllMocks();
  boundary.currentAdmin.mockResolvedValue(null);
  boundary.readCrmSession.mockResolvedValue({ ok: true, value: { agentId: AGENT } });
  boundary.enginePortalSession.mockResolvedValue({
    ok: true,
    value: { role: 'agent_owner', tenantId: AGENT },
  });
  boundary.service.mockReturnValue({ rpc: boundary.rpc });
  boundary.rpc.mockResolvedValue({ data: CONFIRMATION, error: null });
});

it('records the authenticated agent and full displayed version without accepting a caller actor', async () => {
  await expect(submit(REVIEW)).resolves.toEqual({ ok: true });
  expect(boundary.rpc).toHaveBeenCalledExactlyOnceWith('confirm_policy_term', {
    p_agent: AGENT,
    p_actor: AGENT,
    p_policy: POLICY,
    p_expected_updated_at: STAMP,
    p_evidence_ref: 'Carátula de emisión SIM-001',
  });
  expect(boundary.currentAdmin).not.toHaveBeenCalled();
  expect(boundary.enginePortalSession).not.toHaveBeenCalled();
  expect(boundary.revalidatePath).not.toHaveBeenCalled();
});

it('allows an authorized owner to send a review for the selected agent', async () => {
  boundary.currentAdmin.mockResolvedValue({ id: ADMIN, role: 'owner' });
  await expect(submit({ ...REVIEW, agentId: OTHER })).resolves.toEqual({
    ok: true,
  });
  expect(boundary.rpc).toHaveBeenCalledExactlyOnceWith(
    'confirm_policy_term',
    expect.objectContaining({ p_agent: OTHER, p_actor: ADMIN, p_policy: POLICY }),
  );
});

it('denies a cross-agent request unless the session permits writes in that view', async () => {
  await expect(submit({ ...REVIEW, agentId: OTHER })).resolves.toEqual({
    ok: false,
    error: 'Tu sesión no tiene permiso para confirmar esta vigencia.',
  });
  boundary.currentAdmin.mockResolvedValue({ id: ADMIN, role: 'admin' });
  await expect(submit({ ...REVIEW, agentId: OTHER })).resolves.toMatchObject({
    ok: false,
  });
  boundary.readCrmSession.mockResolvedValue({ ok: false });
  await expect(submit(REVIEW)).resolves.toMatchObject({ ok: false });
  expect(boundary.service).not.toHaveBeenCalled();
});

it.each([
  null,
  { ...REVIEW, policyId: 'invalid' },
  { ...REVIEW, conversationId: 'invalid' },
  { ...REVIEW, expectedUpdatedAt: '2026-12-08T16:00:00' },
  { ...REVIEW, evidenceRef: '  ' },
  { ...REVIEW, evidenceRef: 'x'.repeat(257) },
  { ...REVIEW, evidenceRef: 'referencia\nfolio' },
  { ...REVIEW, actorId: ADMIN },
  { ...REVIEW, p_agent: OTHER },
])(
  'rejects an invalid review before checking privileges or contacting the database (%j)',
  async (input) => {
    await expect(submit(input)).resolves.toEqual({
      ok: false,
      error: 'Revisa la ficha y la referencia del documento de emisión.',
    });
    expect(boundary.readCrmSession).not.toHaveBeenCalled();
    expect(boundary.service).not.toHaveBeenCalled();
  },
);

it('asks for a reload when the SQL review cannot confirm the submitted version or policy', async () => {
  boundary.rpc.mockResolvedValue({ data: null, error: null });
  await expect(submit(REVIEW)).resolves.toEqual({
    ok: false,
    error:
      'Recarga la ficha y revisa el número, las fechas y el estado de la póliza para confirmar.',
  });
  expect(boundary.rpc).toHaveBeenCalledWith(
    'confirm_policy_term',
    expect.objectContaining({ p_expected_updated_at: STAMP }),
  );
});

it('reports database failure without logging the evidence or returning a confirmation', async () => {
  boundary.rpc.mockResolvedValue({
    data: null,
    error: { code: 'XX000', message: REVIEW.evidenceRef },
  });
  await expect(submit(REVIEW)).resolves.toEqual({
    ok: false,
    error: 'No se pudo guardar la confirmación. Intenta de nuevo.',
  });
  expect(boundary.logError).toHaveBeenCalledExactlyOnceWith('policy_term_confirmation_failed', {
    code: 'XX000',
  });
});

it('confirms and binds a policy to the selected case in one RPC for the same owner with AAL2', async () => {
  await expect(submit({ ...REVIEW, conversationId: CONVERSATION })).resolves.toEqual({ ok: true });
  expect(boundary.rpc).toHaveBeenCalledExactlyOnceWith('confirm_policy_term_for_case', {
    p_agent: AGENT,
    p_actor: AGENT,
    p_policy: POLICY,
    p_expected_updated_at: STAMP,
    p_evidence_ref: 'Carátula de emisión SIM-001',
    p_conversation: CONVERSATION,
  });
  expect(boundary.revalidatePath).toHaveBeenCalledExactlyOnceWith(
    `/clientes/casos/${CONVERSATION}`,
  );
});

it.each([
  { ok: false, error: 'mfa' },
  { ok: true, value: { role: 'inbox_operator', tenantId: AGENT } },
  { ok: true, value: { role: 'agent_owner', tenantId: OTHER } },
])('denies case linking without the owning AAL2 engine session (%j)', async (session) => {
  boundary.enginePortalSession.mockResolvedValue(session);
  await expect(submit({ ...REVIEW, conversationId: CONVERSATION })).resolves.toMatchObject({
    ok: false,
  });
  expect(boundary.service).not.toHaveBeenCalled();
  expect(boundary.revalidatePath).not.toHaveBeenCalled();
});

it('never accepts a case link in an admin view even when the admin can edit the portfolio', async () => {
  boundary.currentAdmin.mockResolvedValue({ id: ADMIN, role: 'owner' });
  await expect(
    submit({ ...REVIEW, agentId: OTHER, conversationId: CONVERSATION }),
  ).resolves.toMatchObject({ ok: false });
  expect(boundary.service).not.toHaveBeenCalled();
});

it.each([
  ['P2101', 'El expediente debe estar vinculado al único contratante de la póliza.'],
  ['P2102', 'La póliza ya tiene otro expediente de origen.'],
])(
  'returns a stable case-binding error without exposing database details for %s',
  async (code, error) => {
    boundary.rpc.mockResolvedValue({ data: null, error: { code, message: REVIEW.evidenceRef } });
    await expect(submit({ ...REVIEW, conversationId: CONVERSATION })).resolves.toEqual({
      ok: false,
      error,
    });
    expect(boundary.revalidatePath).not.toHaveBeenCalled();
    expect(boundary.logError).not.toHaveBeenCalled();
  },
);
