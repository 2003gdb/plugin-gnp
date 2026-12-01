import type { Metadata } from 'next';
import type { JSX } from 'react';
import { WhatsAppDemo } from '@/components/demo/whatsapp-demo';

export const metadata: Metadata = {
  title: 'Demo de WhatsApp',
  description: 'Una conversación de ejemplo: el asistente atiende al cliente y el agente cotiza.',
};

/** Public page with only the WhatsApp animation, to share or record. */
export default function DemoPage(): JSX.Element {
  return (
    <main className="grid min-h-dvh place-items-center px-5 py-8">
      <WhatsAppDemo />
    </main>
  );
}
