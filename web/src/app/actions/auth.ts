'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { appUrl } from '@/lib/env';
import { readSessionClaims } from '@/lib/session-claims';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { logger } from '@/platform/logger';
import type { ActionResult } from '@/types';

const MIN_PASSWORD = 6;
const GENERIC_ERROR = 'Algo salió mal. Intenta de nuevo.';
const PASSWORD_ERROR = `La contraseña debe tener al menos ${String(MIN_PASSWORD)} caracteres.`;
const EXISTING_ACCOUNT_ERROR = 'Ese correo ya tiene cuenta.';
const EMAIL_FORMAT_ERROR = 'Revisa que tu correo esté bien escrito.';
const RATE_LIMIT_ERROR = 'Demasiados intentos. Espera un momento.';

export type SignUpResult = ActionResult | { ok: false; error: string; code: 'email_exists' };

// A missing field or a file counts as empty text.
const FormString = z.string().catch('');

function field(formData: FormData, key: string): string {
  return FormString.parse(formData.get(key));
}

function text(formData: FormData, key: string): string {
  return field(formData, key).trim();
}

function signUpError(code: string | undefined): SignUpResult {
  if (code === undefined) return { ok: false, error: GENERIC_ERROR };
  switch (code) {
    case 'user_already_exists':
    case 'email_exists':
      return { ok: false, error: EXISTING_ACCOUNT_ERROR, code: 'email_exists' };
    case 'weak_password':
      return { ok: false, error: PASSWORD_ERROR };
    case 'email_address_invalid':
    case 'validation_failed':
      return { ok: false, error: EMAIL_FORMAT_ERROR };
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return { ok: false, error: RATE_LIMIT_ERROR };
    default:
      return { ok: false, error: GENERIC_ERROR };
  }
}

function signInError(code: string | undefined): string {
  if (code === undefined) return GENERIC_ERROR;
  switch (code) {
    case 'invalid_credentials':
      return 'Correo o contraseña incorrectos.';
    case 'email_not_confirmed':
      return 'Primero confirma tu correo con el link que te enviamos.';
    case 'email_address_invalid':
    case 'validation_failed':
      return EMAIL_FORMAT_ERROR;
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return RATE_LIMIT_ERROR;
    case 'user_banned':
      return 'Esta cuenta está desactivada. Avisa al administrador.';
    default:
      return GENERIC_ERROR;
  }
}

function resetPasswordError(code: string | undefined): string {
  if (code === undefined) return GENERIC_ERROR;
  switch (code) {
    case 'email_address_invalid':
    case 'validation_failed':
      return EMAIL_FORMAT_ERROR;
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return RATE_LIMIT_ERROR;
    default:
      return GENERIC_ERROR;
  }
}

function updatePasswordError(code: string | undefined): string {
  if (code === undefined) return GENERIC_ERROR;
  switch (code) {
    case 'same_password':
      return 'Usa una contraseña diferente a la anterior.';
    case 'weak_password':
      return PASSWORD_ERROR;
    case 'over_request_rate_limit':
      return RATE_LIMIT_ERROR;
    case 'session_not_found':
    case 'user_not_found':
    case 'reauthentication_needed':
      return 'Tu link expiró. Pide uno nuevo para cambiar tu contraseña.';
    default:
      return GENERIC_ERROR;
  }
}

function isDuplicateSignUp(user: { identities?: unknown[] | null } | null): boolean {
  return user !== null && Array.isArray(user.identities) && user.identities.length === 0;
}

export async function signUp(
  _prev: SignUpResult | null,
  formData: FormData,
): Promise<SignUpResult> {
  const name = text(formData, 'name');
  const email = text(formData, 'email').toLowerCase();
  const password = field(formData, 'password');

  if (name === '' || email === '') return { ok: false, error: 'Escribe tu nombre y tu correo.' };
  if (password.length < MIN_PASSWORD) return { ok: false, error: PASSWORD_ERROR };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { name }, emailRedirectTo: `${appUrl()}/auth/confirm?next=/bienvenida` },
  });
  if (error !== null) {
    logger.error('sign_up_failed', { error });
    return signUpError(error.code);
  }
  // When email confirmation is on, Supabase hides duplicate emails behind a fake user with
  // identities: [] and sends no email. Surface the duplicate so the agent knows to sign in.
  if (isDuplicateSignUp(data.user)) {
    return { ok: false, error: EXISTING_ACCOUNT_ERROR, code: 'email_exists' };
  }
  if (data.user === null && data.session === null) {
    logger.error('sign_up_empty_response', {});
    return { ok: false, error: GENERIC_ERROR };
  }
  // Email confirmation is on: the agent finishes from the link (/auth/confirm).
  if (data.session === null) redirect('/confirma-correo');

  redirect('/bienvenida');
}

export async function signIn(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const email = text(formData, 'email').toLowerCase();
  const password = field(formData, 'password');
  if (email === '' || password === '') {
    return { ok: false, error: 'Escribe tu correo y tu contraseña.' };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error !== null) {
    logger.error('sign_in_failed', { error });
    return { ok: false, error: signInError(error.code) };
  }

  redirect('/clientes');
}

export async function requestPasswordReset(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const email = text(formData, 'email').toLowerCase();
  if (email === '') return { ok: false, error: 'Escribe tu correo.' };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${appUrl()}/auth/confirm?next=/nueva-contrasena`,
  });
  if (error !== null) {
    logger.error('password_reset_request_failed', { error });
    return { ok: false, error: resetPasswordError(error.code) };
  }

  return { ok: true };
}

export async function updatePassword(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  const password = field(formData, 'password');
  const confirmPassword = field(formData, 'confirmPassword');

  if (password.length < MIN_PASSWORD) return { ok: false, error: PASSWORD_ERROR };
  if (password !== confirmPassword) {
    return { ok: false, error: 'Las contraseñas no coinciden.' };
  }

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const session = readSessionClaims(claims?.claims);
  if (session === null) {
    return { ok: false, error: 'Tu link expiró. Pide uno nuevo para cambiar tu contraseña.' };
  }

  const { error } = await supabase.auth.updateUser({ password });
  if (error !== null) {
    logger.error('password_update_failed', { error });
    return { ok: false, error: updatePasswordError(error.code) };
  }
  if (session.mustChangePassword) {
    // The temporary password is gone: drop the flag and the copy kept for the welcome email,
    // then refresh so the new token lacks them.
    const cleared = await createAdminClient().auth.admin.updateUserById(session.userId, {
      app_metadata: { must_change_password: false },
      user_metadata: { temp_password: null },
    });
    if (cleared.error !== null) {
      logger.error('temporary_password_flag_clear_failed', { error: cleared.error });
      return { ok: false, error: GENERIC_ERROR };
    }
    await supabase.auth.refreshSession();
  }

  redirect('/clientes');
}
