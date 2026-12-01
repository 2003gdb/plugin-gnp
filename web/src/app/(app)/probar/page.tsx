import type { JSX } from 'react';
import { TestChat } from '@/components/test-chat';

export default function ProbarPage(): JSX.Element {
  return (
    <div className="mx-auto max-w-md space-y-5 px-5 py-8">
      <div className="space-y-1">
        <h1 className="text-[22px] font-semibold">Revisar asistente</h1>
        <p className="text-neutral-500">Consulta las respuestas y los datos de cada expediente.</p>
      </div>
      <TestChat />
    </div>
  );
}
