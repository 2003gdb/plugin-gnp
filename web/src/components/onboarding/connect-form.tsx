'use client';

import type { JSX } from 'react';
import { connectWhatsapp } from '@/app/actions/whatsapp';
import { logger } from '@/platform/logger';
import { SubmitButton } from './submit-button';

/**
 * The button that sends the agent to Facebook's connection window. Facebook asks there for the
 * business website, so the address of the agent's page goes to the clipboard on the way out.
 */
export function ConnectForm({ pageUrl }: { pageUrl: string }): JSX.Element {
  function copyPageLink(): void {
    // A browser that refuses the clipboard must not stop the connection: the link stays on screen.
    try {
      navigator.clipboard.writeText(pageUrl).catch((error: unknown) => {
        logger.warn('copy_page_link_failed', { error });
      });
    } catch (error) {
      logger.warn('copy_page_link_failed', { error });
    }
  }

  return (
    <form action={connectWhatsapp} onSubmit={copyPageLink} className="space-y-3">
      <p className="text-base text-neutral-600">
        Al continuar copiamos el enlace de tu página. Pégalo cuando Facebook pida el sitio web de tu
        negocio.
      </p>
      <SubmitButton pendingLabel="Conectando...">Conectar WhatsApp</SubmitButton>
    </form>
  );
}
