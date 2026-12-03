import 'server-only';

// Who is an admin. Owners come from ADMIN_USER_IDS and can name or remove admins; named admins are rows
// of public.portal_admins and can only look ("ver como"). Every check starts from the verified session.
import { notFound, redirect } from 'next/navigation';
import { getCurrentAgent } from '@/lib/auth';
import { readAgendaSession } from '@/lib/crm/agenda-session';
import { createAdminClient } from '@/lib/supabase/admin';
import { portalRequiresMfa } from '@/platform/config/portal-mfa';
import { serverConfig } from '@/platform/config/server';
import { logger } from '@/platform/logger';

export interface Account {
  readonly id: string;
  readonly name: string;
  readonly email: string;
}
export type AdminRole = 'owner' | 'admin';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
export const isUuid = (v: string): boolean => UUID.test(v);

/** Pure rule, exported for tests. */
export function roleOf(
  id: string | null,
  owners: readonly string[],
  admins: readonly string[],
): AdminRole | null {
  if (id === null) return null;
  if (owners.includes(id)) return 'owner';
  return admins.includes(id) ? 'admin' : null;
}

async function namedAdminIds(): Promise<string[]> {
  const { data, error } = await createAdminClient().from('portal_admins').select('user_id');
  if (error !== null) {
    logger.error('admin_list_failed', { error });
    return []; // fail closed: only owners get in
  }
  return data.map((r) => r.user_id);
}

/** The verified signed-in account and its admin role, or null. */
export async function currentAdmin(): Promise<{ id: string; role: AdminRole } | null> {
  const access = await readAgendaSession();
  const id = access.ok ? access.value.agentId : null;
  const role = roleOf(id, serverConfig().adminUserIds, id === null ? [] : await namedAdminIds());
  return id !== null && role !== null ? { id, role } : null;
}

/**
 * The admin, for an admin page. When MFA is required, an admin signed in without it is sent to verify it; anyone else gets a plain 404, so the routes are not revealed.
 */
export async function requireAdmin(): Promise<{ id: string; role: AdminRole }> {
  const admin = await currentAdmin();
  if (admin !== null) return admin;
  if (!portalRequiresMfa()) notFound();
  const agent = await getCurrentAgent();
  if (
    agent !== null &&
    roleOf(agent.id, serverConfig().adminUserIds, await namedAdminIds()) !== null
  )
    redirect('/verificar');
  notFound();
}

export async function listAccounts(): Promise<Account[]> {
  const { data, error } = await createAdminClient()
    .from('agents')
    .select('id, name, email')
    .order('name');
  if (error !== null) {
    logger.error('admin_accounts_failed', { error });
    throw new Error('No se pudieron cargar las cuentas.');
  }
  return data;
}

export async function listAdmins(): Promise<{ owners: string[]; admins: string[] }> {
  return { owners: [...serverConfig().adminUserIds], admins: await namedAdminIds() };
}

export async function grantAdmin(ownerId: string, userId: string): Promise<void> {
  const { error } = await createAdminClient()
    .from('portal_admins')
    .upsert(
      { user_id: userId, granted_by: ownerId },
      { onConflict: 'user_id', ignoreDuplicates: true },
    );
  if (error !== null) {
    logger.error('admin_grant_failed', { error });
    throw new Error('No se pudo dar acceso.');
  }
  logger.info('admin_granted', { ownerId, userId });
}

export async function revokeAdmin(ownerId: string, userId: string): Promise<void> {
  const { error } = await createAdminClient().from('portal_admins').delete().eq('user_id', userId);
  if (error !== null) {
    logger.error('admin_revoke_failed', { error });
    throw new Error('No se pudo quitar el acceso.');
  }
  logger.info('admin_revoked', { ownerId, userId });
}
