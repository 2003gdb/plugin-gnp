import type { JSX } from 'react';
import { TestChat } from '@/components/test-chat';
import { requireAgent } from '@/lib/auth';
import { readTrialConnection } from '@/lib/whatsapp/trial-connection';

export default async function ProbarPage(): Promise<JSX.Element> {
  const agent = await requireAgent();
  const connection = await readTrialConnection(agent.id);
  return (
    <div className="mx-auto max-w-md space-y-5 px-5 py-8">
      <div className="space-y-1">
        <h1 className="text-[22px] font-semibold">Prueba y revisa tu asistente</h1>
        <p className="text-neutral-500">
          Conversa por WhatsApp y consulta los datos en su expediente.
        </p>
      </div>
      <TestChat connection={connection} />
    </div>
  );
}
