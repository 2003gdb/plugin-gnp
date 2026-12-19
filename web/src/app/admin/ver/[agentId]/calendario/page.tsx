import type { JSX } from 'react';
import { CalendarView } from '@/components/calendar/calendar-view';
import { requireViewAs, viewedAttention, viewedConnection } from '@/lib/admin/view-as';
import { loadAgentCalendar } from '@/lib/crm/agent-calendar-data';
import { EMPTY_ATTENTION } from '@/lib/crm/attention';
import { mexicoToday } from '@/lib/crm/carrier-calendar';
import { hasConfiguredWhatsapp } from '@/lib/whatsapp/crm-status';

export default async function ViewAsCalendarPage({
  params,
  searchParams,
}: PageProps<'/admin/ver/[agentId]/calendario'>): Promise<JSX.Element> {
  const [{ agentId }, search] = await Promise.all([params, searchParams]);
  const adminId = await requireViewAs(agentId);
  const hasBotEngine = hasConfiguredWhatsapp(await viewedConnection(agentId));
  const calendar = await loadAgentCalendar({
    agentId,
    viewAs: agentId,
    rawMonth: search['mes'],
    today: mexicoToday(),
    readAttention: async () => (hasBotEngine ? viewedAttention(agentId, 'todas') : EMPTY_ATTENTION),
  });
  return (
    <CalendarView
      {...calendar}
      clientPanel={{ scope: `admin:${adminId}:${agentId}`, viewAs: agentId, hasBotEngine }}
    />
  );
}
