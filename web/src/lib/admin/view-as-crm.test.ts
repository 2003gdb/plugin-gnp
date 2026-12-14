import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_ATTENTION } from '@/lib/crm/attention';
import { viewedAttention, viewedAttentionQueue, viewedClient } from './view-as';

const boundary = vi.hoisted(() => ({
  session: vi.fn(),
  connection: vi.fn(),
  clientRecord: vi.fn(),
  caseLinks: vi.fn(),
  attention: vi.fn(),
  queue: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('./view-as-portal', () => ({ viewAsPortalSession: boundary.session }));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({}) }));
vi.mock('@/lib/whatsapp/crm-connection', () => ({ readCrmConnection: boundary.connection }));
vi.mock('@/lib/crm/clients-data', () => ({}));
vi.mock('@/lib/crm/client-detail-data', () => ({ queryClientRecord: boundary.clientRecord }));
vi.mock('@/lib/crm/client-links', () => ({ contactLinks: boundary.caseLinks }));
vi.mock(import('@/lib/crm/attention'), async (importOriginal) => ({
  ...(await importOriginal()),
  loadAttention: boundary.attention,
}));
vi.mock('@/lib/crm/attention-queue-data', () => ({
  loadAttentionQueue: boundary.queue,
  toBotCaseRows: () => [],
}));

const ADMIN = '0193b2c4-0000-7000-8000-000000008098';
const VIEWED = '0193b2c4-0000-7000-8000-000000008099';
const CONTACT = '0193b2c4-0000-7000-8000-000000008100';
const record = { id: CONTACT, name: 'Synthetic client' };
const pending = {
  provider: 'kapso',
  status: 'pending',
  display_phone: null,
  phone_number_id: null,
};

beforeEach(() => {
  vi.resetAllMocks();
  boundary.session.mockResolvedValue({ ok: true, value: { tenantId: VIEWED } });
  boundary.connection.mockResolvedValue(pending);
  boundary.clientRecord.mockResolvedValue(record);
});

describe('CRM in ver como', () => {
  it('keeps the commercial client and queue without reading the unconfigured agent’s engine', async () => {
    expect(await viewedAttention(VIEWED, 'todas')).toEqual(EMPTY_ATTENTION);
    await viewedAttentionQueue(VIEWED, EMPTY_ATTENTION);
    expect(boundary.queue).toHaveBeenCalledWith(VIEWED, { botCases: [], hasBotEngine: false });
    expect(await viewedClient(ADMIN, VIEWED, CONTACT)).toMatchObject({
      ...record,
      canEditCommercial: false,
      links: { ids: [], message: null, mfa: false },
    });
    expect(boundary.attention).not.toHaveBeenCalled();
    expect(boundary.caseLinks).not.toHaveBeenCalled();
  });

  it('retains bot capability for a connected agent whose queue is empty', async () => {
    boundary.connection.mockResolvedValue({ ...pending, status: 'connected' });
    boundary.attention.mockResolvedValue(EMPTY_ATTENTION);

    expect(await viewedAttention(VIEWED, 'todas')).toEqual(EMPTY_ATTENTION);
    await viewedAttentionQueue(VIEWED, EMPTY_ATTENTION);
    expect(boundary.queue).toHaveBeenCalledWith(VIEWED, { botCases: [], hasBotEngine: true });
    expect(boundary.attention).toHaveBeenCalledOnce();
  });

  it('checks the impersonator before reading a commercial client or its channel', async () => {
    boundary.session.mockResolvedValue({ ok: false, error: 'mfa' });

    await expect(viewedAttention(VIEWED, 'todas')).rejects.toMatchObject({ issue: 'mfa' });
    expect(await viewedClient(ADMIN, VIEWED, CONTACT)).toBeNull();
    expect(boundary.connection).not.toHaveBeenCalled();
    expect(boundary.clientRecord).not.toHaveBeenCalled();
  });
});
