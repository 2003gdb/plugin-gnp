import { redirect } from 'next/navigation';
import type { JSX } from 'react';
import { CalendarView } from '@/components/calendar/calendar-view';
import { loadAgentCalendar } from '@/lib/crm/agent-calendar-data';
import { readCrmSession } from '@/lib/crm/agenda-session';
import { loadAttention } from '@/lib/crm/attention';
import { mexicoToday } from '@/lib/crm/carrier-calendar';
import { createClient } from '@/lib/supabase/server';

export default async function CalendarioPage({
  searchParams,
}: PageProps<'/calendario'>): Promise<JSX.Element> {
  const [access, search] = await Promise.all([readCrmSession(), searchParams]);
  if (!access.ok) redirect(access.error === 'session' ? '/entrar' : '/clientes');
  const { agentId, hasBotEngine, engineSession } = access.value;
  const calendar = await loadAgentCalendar({
    agentId,
    rawMonth: search['mes'],
    today: mexicoToday(),
    readAttention: async () =>
      loadAttention({
        db: await createClient(),
        agentId,
        session: engineSession,
        filter: 'todas',
        hasBotEngine,
      }),
  });
  return <CalendarView {...calendar} clientPanel={{ scope: agentId, hasBotEngine }} />;
}
