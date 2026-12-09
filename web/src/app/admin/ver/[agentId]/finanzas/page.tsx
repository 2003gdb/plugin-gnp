import type { JSX } from 'react';
import { FinancePage } from '@/components/crm/finance/finance-page';
import { requireViewAs } from '@/lib/admin/view-as';

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ agentId: string }>;
  searchParams: Promise<{ mes?: string | string[] }>;
}): Promise<JSX.Element> {
  const { agentId } = await params;
  await requireViewAs(agentId);
  return (
    <FinancePage agent={agentId} base={`/admin/ver/${agentId}`} filter={(await searchParams).mes} />
  );
}
