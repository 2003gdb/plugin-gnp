import type { JSX } from 'react';
import { TestChat } from './test-chat';

/** "Probar asistente": the agent's page and an admin's "ver como" of it. */
export function ReviewAssistant({ clientsHref }: { clientsHref: string }): JSX.Element {
  return (
    <div className="mx-auto max-w-md space-y-5 px-5 py-8">
      <div className="space-y-1">
        <h1 className="text-[22px] font-semibold">Revisar asistente</h1>
        <p className="text-neutral-500">Consulta las respuestas y los datos de cada expediente.</p>
      </div>
      <TestChat clientsHref={clientsHref} />
    </div>
  );
}
