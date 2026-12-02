import type { Metadata } from 'next';
import type { JSX } from 'react';
import { CrmDemo } from '@/components/demo/crm-demo';

export const metadata: Metadata = {
  title: 'Demo del CRM',
  description:
    'Un cliente llega desde WhatsApp y el agente lo revisa, lo cotiza y anota en el CRM.',
};

/** Public page with only the CRM animation, to share or record. */
export default function CrmDemoPage(): JSX.Element {
  return (
    <main className="flex min-h-dvh items-center justify-center px-5 py-8">
      <CrmDemo />
    </main>
  );
}
