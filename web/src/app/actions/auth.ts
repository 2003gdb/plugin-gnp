'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { appUrl } from '@/lib/env';
import { createClient } from '@/lib/supabase/server';
import { logger } from '@/platform/logger';
import type { ActionResult } from '@/types';

const MIN_PASSWORD = 6;
const GENERIC_ERROR = 'Algo salió mal. Intenta de nuevo.';
const PASSWORD_ERROR = `La contraseña debe tener al menos ${String(MIN_PASSWORD)} caracteres.`;

// A missing field or a file counts as empty text.
const FormString = z.string().catch('');

function field(formData: FormData, key: string): string {
  return FormString.parse(formData.get(key));
}

function text(formData: FormData, key: string): string {
  return field(formData, key).trim();
}

function signUpError(code: string | undefined): string {
  if (code === undefined) return GENERIC_ERROR;
  switch (code) {
    case 'user_already_exists':
    case 'email_exists':
      return 'Ese correo ya tiene cuenta. Entra con tu contraseña.';
    case 'weak_password':
      return PASSWORD_ERROR;
    case 'email_address_invalid':
    case 'validation_failed':
      return 'Revisa que tu correo esté bien escrito.';
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return 'Demasiados intentos. Espera un momento.';
    default:
      return GENERIC_ERROR;
  }
}

export async function signUp(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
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
    return { ok: false, error: signUpError(error.code) };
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
    if (error.code === 'email_not_confirmed') {
      return { ok: false, error: 'Primero confirma tu correo con el link que te enviamos.' };
    }
    const wrong = error.code === 'invalid_credentials';
    return { ok: false, error: wrong ? 'Correo o contraseña incorrectos' : GENERIC_ERROR };
  }

  redirect('/clientes');
}
