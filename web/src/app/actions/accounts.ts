'use server';

// Ajustes → Cuentas. The portfolio's admin (the agent who owns it) adds and removes accounts.
// A new account gets a temporary password shown to the admin, and an email with a sign-in link
// and the same password (Supabase's "Magic link" template reads user_metadata.temp_password).
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { temporaryPassword } from '@/lib/accounts/temporary-password';
import { currentSession } from '@/lib/auth';
import { appUrl, supabasePublishableKey, supabaseUrl } from '@/lib/env';
import { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/platform/logger';
import type { ActionResult, CreatedPortfolioAccount } from '@/types';

const GENERIC_ERROR = 'Algo salió mal. Intenta de nuevo.';
const ADMIN_ONLY = 'Solo el administrador puede cambiar las cuentas.';

const accountInput = z.object({
  name: z.string().trim().min(1, 'Escribe su nombre.').max(120, 'El nombre es muy largo.'),
  email: z.string().trim().toLowerCase().pipe(z.email('Revisa el correo.')),
});

/** The signed-in admin's portfolio, or null when the account was added by someone else. */
async function adminPortfolio(): Promise<string | null> {
  const session = await currentSession();
  return session !== null && session.userId === session.agentId ? session.agentId : null;
}

/**
 * Supabase's sign-in link email. An implicit-flow client, so the link works on the person's own
 * device (no code verifier kept in this server). Lands on /auth/enlace.
 */
async function sendSignInLink(email: string): Promise<boolean> {
  const client = createSupabaseClient(supabaseUrl(), supabasePublishableKey(), {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      flowType: 'implicit',
    },
  });
  const { error } = await client.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: `${appUrl()}/auth/enlace` },
  });
  if (error !== null) logger.error('portfolio_account_email_failed', { code: error.code });
  return error === null;
}

export async function createPortfolioAccount(input: {
  name: string;
  email: string;
}): Promise<ActionResult<CreatedPortfolioAccount>> {
  const parsed = accountInput.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? GENERIC_ERROR };
  }
  const agentId = await adminPortfolio();
  if (agentId === null) return { ok: false, error: ADMIN_ONLY };

  const { name, email } = parsed.data;
  const tempPassword = temporaryPassword();
  const db = createAdminClient();
  // The new-user trigger reads this invite (app_metadata arrives too late for it). Only this
  // server can write invites, so nobody can join a portfolio by signing up.
  const invite = await db
    .from('portfolio_invites')
    .upsert({ email, agent_id: agentId, name }, { onConflict: 'email' });
  if (invite.error !== null) {
    logger.error('portfolio_invite_failed', { code: invite.error.code });
    return { ok: false, error: GENERIC_ERROR };
  }
  const { data, error } = await db.auth.admin.createUser({
    email,
    password: tempPassword,
    email_confirm: true,
    // Kept only until the first password change (updatePassword clears it).
    user_metadata: { name, temp_password: tempPassword },
    app_metadata: { portfolio_agent_id: agentId, must_change_password: true },
  });
  if (error !== null) {
    await db.from('portfolio_invites').delete().eq('email', email);
    if (error.code === 'email_exists') return { ok: false, error: 'Ese correo ya tiene acceso.' };
    if (error.code === 'email_address_invalid') return { ok: false, error: 'Revisa el correo.' };
    logger.error('portfolio_account_create_failed', { code: error.code });
    return { ok: false, error: GENERIC_ERROR };
  }

  const emailSent = await sendSignInLink(email);
  return {
    ok: true,
    data: {
      account: { id: data.user.id, name, email, admin: false },
      tempPassword,
      emailSent,
    },
  };
}

export async function removePortfolioAccount(userId: string): Promise<ActionResult> {
  const agentId = await adminPortfolio();
  if (agentId === null) return { ok: false, error: ADMIN_ONLY };
  const db = createAdminClient();
  const { data: member, error } = await db
    .from('portfolio_members')
    .select('user_id')
    .eq('user_id', userId)
    .eq('agent_id', agentId)
    .maybeSingle();
  if (error !== null) {
    logger.error('portfolio_account_read_failed', { code: error.code });
    return { ok: false, error: GENERIC_ERROR };
  }
  if (member === null) return { ok: false, error: 'Esa cuenta ya no está en tu cartera.' };
  // Deleting the login ends its sessions and, by cascade, its place in the portfolio.
  const removed = await db.auth.admin.deleteUser(userId);
  if (removed.error !== null) {
    logger.error('portfolio_account_remove_failed', { code: removed.error.code });
    return { ok: false, error: GENERIC_ERROR };
  }
  return { ok: true };
}
