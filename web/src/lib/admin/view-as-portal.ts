import 'server-only';

// The engine's portal views (cases, case files, assistant settings) as the viewed agent sees them, for an
// admin's "ver como". Reads go through public.admin_portal_read (service key, migration 20261202160000)
// after the admin check. Nothing here can send an action to the engine: capture always refuses and
// actionsConfigured is false, so every case control and correction shows disabled. The field catalog is
// the same for every agent and comes from the admin's own session.
import { z } from 'zod';
import type { PortalClient, ReadRequest } from '@/lib/engine-portal/client';
import type { PortalResult } from '@/lib/engine-portal/result';
import { enginePortalSession, type PortalSession } from '@/lib/engine-portal/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { nullableRpc } from '@/lib/supabase/nullable-rpc';
import { logger } from '@/platform/logger';
import { currentAdmin, isUuid } from './admins';

const PAGE = 200;
const MAX_ROWS = 5000;

async function readPageAs<T>(
  agentId: string,
  input: ReadRequest<T>,
  offset: number,
): Promise<PortalResult<readonly T[]>> {
  const { data, error } = await nullableRpc(createAdminClient(), 'admin_portal_read', {
    p_tenant: agentId,
    p_view: input.view,
    p_conversation: input.conversationId ?? null,
    p_action: input.actionId ?? null,
    p_offset: offset,
  });
  if (error !== null) {
    logger.error('admin_portal_read_failed', { view: input.view, code: error.code });
    return { ok: false, error: 'unavailable' };
  }
  const parsed = z.array(input.schema).safeParse(data);
  return parsed.success ? { ok: true, value: parsed.data } : { ok: false, error: 'invalid_data' };
}

function readAs(agentId: string): PortalClient['read'] {
  return async <T>(input: ReadRequest<T>): Promise<PortalResult<readonly T[]>> => {
    const rows: T[] = [];
    try {
      while (rows.length <= MAX_ROWS) {
        const page = await readPageAs(agentId, input, rows.length);
        if (!page.ok) return page;
        rows.push(...page.value);
        if (page.value.length < PAGE) return { ok: true, value: rows };
      }
      // Never turn a truncated history into a complete case file.
      return { ok: false, error: 'unavailable' };
    } catch {
      return { ok: false, error: 'unavailable' };
    }
  };
}

/** The engine as agentId sees it, read only; a failure when the caller is not an admin. */
export async function viewAsPortalSession(agentId: string): Promise<PortalResult<PortalSession>> {
  if (!isUuid(agentId) || (await currentAdmin()) === null) return { ok: false, error: 'forbidden' };
  const own = await enginePortalSession();
  return {
    ok: true,
    value: {
      tenantId: agentId,
      role: 'agent_owner',
      actionsConfigured: false,
      client: {
        read: readAs(agentId),
        capture: () => Promise.resolve({ ok: false, error: 'forbidden', definitive: true }),
        catalog: () => (own.ok ? own.value.client.catalog() : Promise.resolve(own)),
        autoIntake: () => Promise.resolve({ ok: false, error: 'forbidden' }),
        confirmedPolicyTerm: () => Promise.resolve({ ok: false, error: 'forbidden' }),
      },
    },
  };
}

/** The signed-in agent's engine session, or the admin's read-only "ver como" one when viewAs is set. */
export function portalSessionFor(viewAs: string | undefined): Promise<PortalResult<PortalSession>> {
  return viewAs === undefined ? enginePortalSession() : viewAsPortalSession(viewAs);
}
