import type { JSX } from 'react';
import { FinancePage } from '@/components/finance/finance-page';
import { requireViewAs, viewedConnection } from '@/lib/admin/view-as';
import { hasConfiguredWhatsapp } from '@/lib/whatsapp/crm-status';

// The agent's Finanzas in "ver como": the same read-only page.
export default async function ViewAsFinanzasPage({
  params,
  searchParams,
}: PageProps<'/admin/ver/[agentId]/finanzas'>): Promise<JSX.Element> {
  const { agentId } = await params;
  const adminId = await requireViewAs(agentId);
  const hasBotEngine = hasConfiguredWhatsapp(await viewedConnection(agentId));
  return (
    <FinancePage
      agentId={agentId}
      viewAs={agentId}
      month={(await searchParams)['mes']}
      clientPanel={{ scope: `admin:${adminId}:${agentId}`, hasBotEngine }}
    />
  );
}
