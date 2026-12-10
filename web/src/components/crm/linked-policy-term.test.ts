import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vitest';
import type { PortalClient } from '@/lib/engine-portal/client';
import { LinkedPolicyTerm } from './linked-policy-term';

const { createClient, confirmPolicyTermAction } = vi.hoisted(() => ({
  createClient: vi.fn(),
  confirmPolicyTermAction: vi.fn(),
}));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/server', () => ({ createClient }));
vi.mock('@/app/(app)/clientes/policy-term-actions', () => ({ confirmPolicyTermAction }));

const TENANT = 'a0000000-0000-4000-8000-000000000001';
const CASE = 'a0000000-0000-4000-8000-000000000002';
const HOLDER = 'a0000000-0000-4000-8000-000000000003';
const POLICY = 'a0000000-0000-4000-8000-000000000004';
const OTHER = 'a0000000-0000-4000-8000-000000000005';
const ISSUED = {
  insurer: 'GNP',
  policy_number: 'SYNTHETIC-POLICY',
  issued_on: '2026-10-01',
  start_on: '2026-11-01',
  end_on: '2027-10-31',
  cancelled: false,
  cancel_ot: null,
  cancel_date: null,
  updated_at: '2026-12-08T16:00:00+00:00',
};
const confirmedPolicyTerm = vi.fn().mockResolvedValue({ ok: false, error: 'not_found' });
const client: PortalClient = {
  read: vi.fn(),
  capture: vi.fn(),
  catalog: vi.fn(),
  autoIntake: vi.fn(),
  confirmedPolicyTerm,
};

function returnPolicy(policy: typeof ISSUED): void {
  const query = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    limit: vi.fn().mockResolvedValue({ data: [{ policy_id: POLICY, policy }], error: null }),
  };
  createClient.mockResolvedValue({ from: vi.fn().mockReturnValue(query) });
}

async function render(requestedPolicyId: unknown): Promise<string> {
  return renderToStaticMarkup(
    await LinkedPolicyTerm({
      conversationId: CASE,
      session: { tenantId: TENANT, role: 'agent_owner', actionsConfigured: true, client },
      contactId: HOLDER,
      requestedPolicyId,
    }),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  returnPolicy(ISSUED);
});

it('backs the explicit linked-case form with the selected issued policy, without confirming on GET', async () => {
  const html = await render(POLICY.toUpperCase());
  expect(html).toContain('Revisar emisión y vigencia');
  expect(html).toContain('31 oct 2027');
  expect(html).toContain('Confirmar vigencia y vincular al expediente');
  expect(confirmedPolicyTerm).toHaveBeenCalledExactlyOnceWith(CASE, POLICY);
  expect(confirmPolicyTermAction).not.toHaveBeenCalled();
});

it.each([undefined, OTHER, [POLICY]])(
  'requires an exact current policy selection (%j)',
  async (id) => {
    const html = await render(id);
    expect(html).toContain('Consultar vigencia');
    expect(html).not.toContain('Confirmar vigencia y vincular al expediente');
    expect(confirmedPolicyTerm).not.toHaveBeenCalled();
  },
);

it('keeps the lookup and leaves a cancelled policy outside the confirmation form', async () => {
  returnPolicy({ ...ISSUED, cancelled: true });
  const html = await render(POLICY);
  expect(html).toContain('La vigencia confirmada no está disponible');
  expect(html).not.toContain('Confirmar vigencia y vincular al expediente');
});
