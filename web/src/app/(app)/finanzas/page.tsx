import type { JSX } from 'react';
import { redirect } from 'next/navigation';
import { FinancePage } from '@/components/crm/finance/finance-page';
import { readAgendaSession } from '@/lib/crm/agenda-session';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string | string[] }>;
}): Promise<JSX.Element> {
  const access = await readAgendaSession();
  if (!access.ok) redirect(access.error === 'mfa' ? '/verificar' : '/clientes');
  return <FinancePage agent={access.value.agentId} base="" filter={(await searchParams).mes} />;
}
