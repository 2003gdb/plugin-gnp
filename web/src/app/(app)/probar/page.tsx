import type { JSX } from 'react';
import { ChatWithStoredData } from '@/components/stored-data';
import { TestChat } from '@/components/test-chat';

// ?datos=1 adds what the database stores for the test customer. For the team only: agents never get
// the link. It shows nothing the agent could not already see in their CRM.
export default async function ProbarPage({ searchParams }: PageProps<'/probar'>): Promise<JSX.Element> {
  const { datos } = await searchParams;
  const withData = datos === '1';
  return (
    <div className={`mx-auto space-y-4 ${withData ? 'max-w-5xl' : 'max-w-md'}`}>
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">Prueba tu asistente</h1>
        <p className="text-neutral-600">Así le contesta a tus clientes por WhatsApp.</p>
      </div>
      {withData ? <ChatWithStoredData /> : <TestChat />}
    </div>
  );
}
