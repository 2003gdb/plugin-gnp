import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { JSX } from 'react';
import { ErrorText, LinkButton, Narrow } from '@/components/ui';
import { requireAgent } from '@/lib/auth';
import { completeKapsoConnection, ConnectError } from '@/lib/whatsapp/kapso-onboarding';
import { retryHref } from '@/lib/whatsapp/retry-href';
import { logger } from '@/platform/logger';

const GENERIC = 'Intenta de nuevo. Si sigue fallando, escríbenos.';

// Kapso sends the agent here after a successful setup link (?phone_number_id=...&display_phone_number=...).
// The number is confirmed with the Kapso API before anything is saved, so forged params do nothing.
export default async function WhatsappListoPage({
  searchParams,
}: PageProps<'/whatsapp/listo'>): Promise<JSX.Element> {
  const agent = await requireAgent();
  const params = await searchParams;
  const rawPhoneNumberId = params['phone_number_id'];
  const phoneNumberId = typeof rawPhoneNumberId === 'string' ? rawPhoneNumberId : '';

  let problem: string | null = phoneNumberId !== '' ? null : GENERIC;
  if (phoneNumberId !== '') {
    try {
      await completeKapsoConnection(agent, phoneNumberId);
    } catch (error) {
      logger.error('whatsapp_listo_failed', { error });
      problem = error instanceof ConnectError ? error.message : GENERIC;
    }
  }

  if (problem === null) redirect(agent.onboarding_step >= 3 ? '/ajustes' : '/bienvenida');

  return (
    <Narrow>
      <h1 className="text-2xl font-semibold">No pudimos terminar la conexión</h1>
      <ErrorText>{problem}</ErrorText>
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
