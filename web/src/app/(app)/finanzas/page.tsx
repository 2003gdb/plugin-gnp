import type { JSX } from 'react';
import { redirect } from 'next/navigation';
import { FinancePage } from '@/components/crm/finance/finance-page';
import { readCrmSession } from '@/lib/crm/agenda-session';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string | string[] }>;
}): Promise<JSX.Element> {
  const access = await readCrmSession();
  if (!access.ok) redirect(access.error === 'session' ? '/entrar' : '/clientes');
  return <FinancePage agent={access.value.agentId} base="" filter={(await searchParams).mes} />;
}
