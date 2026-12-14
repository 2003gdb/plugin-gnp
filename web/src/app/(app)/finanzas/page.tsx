import { redirect } from 'next/navigation';
import type { JSX } from 'react';
import { FinancePage } from '@/components/finance/finance-page';
import { readCrmSession } from '@/lib/crm/agenda-session';

// The agent's earnings and what following up clients is worth (?mes=YYYY-MM picks the month).
export default async function FinanzasPage({
  searchParams,
}: PageProps<'/finanzas'>): Promise<JSX.Element> {
  const access = await readCrmSession();
  if (!access.ok) redirect(access.error === 'session' ? '/entrar' : '/clientes');
  const { agentId, hasBotEngine } = access.value;
  return (
    <FinancePage
      agentId={agentId}
      month={(await searchParams)['mes']}
      clientPanel={{ scope: agentId, hasBotEngine }}
    />
  );
}
