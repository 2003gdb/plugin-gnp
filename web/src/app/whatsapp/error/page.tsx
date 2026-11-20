import Link from 'next/link';
import type { JSX } from 'react';
import { ErrorText, LinkButton, Narrow } from '@/components/ui';
import { getCurrentAgent } from '@/lib/auth';
import { retryHref } from '@/lib/whatsapp/retry-href';

// Kapso sends the agent here when a setup link fails, with an error_code query param.
// config / kapso_unavailable come from our own connect action.
const MESSAGES: Record<string, string> = {
  facebook_auth_failed: 'Cancelaste el inicio de sesión de Facebook.',
  phone_verification_failed: 'No pudimos verificar tu número. Revisa el código e intenta de nuevo.',
  waba_limit_reached: 'Tu cuenta de Facebook ya tiene el máximo de números de WhatsApp Business.',
  token_exchange_failed: 'Facebook no respondió bien. Intenta de nuevo.',
  link_expired: 'El enlace ya caducó. Intenta de nuevo.',
  already_used: 'Este enlace ya se usó. Intenta de nuevo.',
  config: 'La conexión con WhatsApp no está configurada todavía. Avisa al administrador.',
  kapso_unavailable: 'No pudimos abrir la página de conexión. Intenta de nuevo en unos minutos.',
};
const DEFAULT_MESSAGE = 'No pudimos conectar tu WhatsApp. Intenta de nuevo.';

export default async function WhatsappErrorPage({
  searchParams,
}: PageProps<'/whatsapp/error'>): Promise<JSX.Element> {
  const [{ error_code: code }, agent] = await Promise.all([searchParams, getCurrentAgent()]);
  const message = (typeof code === 'string' ? MESSAGES[code] : undefined) ?? DEFAULT_MESSAGE;

  return (
    <Narrow>
      <h1 className="text-2xl font-semibold">No se conectó tu WhatsApp</h1>
      <ErrorText>{message}</ErrorText>
      <LinkButton href={retryHref(agent)}>Intentar de nuevo</LinkButton>
      <Link
        href="/whatsapp/ayuda"
        className="text-center text-sm text-neutral-600 underline hover:text-neutral-900"
      >
        ¿Facebook no aceptó tu número?
      </Link>
    </Narrow>
  );
}
