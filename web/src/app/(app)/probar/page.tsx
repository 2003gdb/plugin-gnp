import type { JSX } from 'react';
import { TestChat } from '@/components/test-chat';

export default function ProbarPage(): JSX.Element {
  return (
    <div className="mx-auto max-w-md space-y-4">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">Prueba tu asistente</h1>
        <p className="text-neutral-600">Así le contesta a tus clientes por WhatsApp.</p>
      </div>
      <TestChat />
    </div>
  );
}
