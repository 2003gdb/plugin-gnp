'use client';

import type { JSX } from 'react';
import { connectWhatsapp } from '@/app/actions/whatsapp';
import { SubmitButton } from './submit-button';

/** The button that sends the agent to Facebook's connection window. */
export function ConnectForm(): JSX.Element {
  return (
    <form action={connectWhatsapp} className="space-y-3">
      <SubmitButton pendingLabel="Conectando...">Conectar WhatsApp</SubmitButton>
    </form>
  );
}
