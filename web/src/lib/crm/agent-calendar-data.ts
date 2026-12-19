import 'server-only';

import { vehicleLabel } from '@/components/crm/portfolio/vehicle-label';
import { toQueueEntries, type QueueEntry } from '@/components/crm/attention-v2/helpers';
import { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/platform/logger';
import { allRows, isMissingColumn } from './attention-observations-data';
import { loadAttentionInputs, loadAttentionQueue, toBotCaseRows } from './attention-queue-data';
import { crmAttentionIssue } from './attention-reasons';
import type { Attention } from './attention';
import { listPaths } from './list-query';
import {
  birthdayInMonth,
  calendarMonth,
  readCalendarMonth,
  type CalendarEvent,
  type CalendarKind,
} from './agent-calendar';
import { estimatedVerificationPeriod, type EstimatedVerification } from './vehicle-verification';

interface AgentCalendar {
  month: string;
  today: string;
  events: CalendarEvent[];
  estimatedVerifications: EstimatedVerification[];
  queueEntries: QueueEntry[];
  failed: CalendarKind[];
  path: string;
}

export async function loadAgentCalendar({
  agentId,
  rawMonth,
  today,
  viewAs,
  readAttention,
}: {
  agentId: string;
  rawMonth: string | string[] | undefined;
  today: string;
  viewAs?: string;
  readAttention: () => Promise<Attention>;
}): Promise<AgentCalendar> {
  const month = readCalendarMonth(rawMonth, today);
  const paths = listPaths(viewAs);
  const db = createAdminClient();
  const results = await Promise.allSettled([
    loadPending(),
    allRows(
      (from, to) =>
        db
          .from('contacts')
          .select('id, name, birth_date')
          .eq('agent_id', agentId)
          .not('birth_date', 'is', null)
          .or('person_type.is.null,person_type.eq.fisica')
          .order('id')
          .range(from, to),
      'calendar birthdays',
    ),
    loadVehicles(),
  ] as const);

  async function loadVehicles() {
    const fields =
      'id, contact_id, brand, sub_brand, description, model_year, plates, circulation_state, contacts!vehicles_agent_id_contact_id_fkey(name)';
    const load = <Fields extends string>(select: Fields) =>
      allRows(
        (from, to) =>
          db.from('vehicles').select(select).eq('agent_id', agentId).order('id').range(from, to),
        'calendar verifications',
      );
    try {
      return await load(`${fields}, verification_due_on`);
    } catch (error) {
      if (!(error instanceof Error) || !isMissingColumn(error.cause)) throw error;
      return (await load(fields)).map((car) => ({ ...car, verification_due_on: null }));
    }
  }

  async function loadPending() {
    const [inputs, attention] = await Promise.allSettled([
      loadAttentionInputs(agentId),
      readAttention(),
    ]);
    if (inputs.status === 'rejected') throw inputs.reason;
    const bot = attention.status === 'fulfilled' ? attention.value : null;
    const botCases = bot === null ? [] : toBotCaseRows(bot);
    const queue = await loadAttentionQueue(agentId, {
      today,
      hasBotEngine: botCases.length > 0,
      botCases,
      inputs: Promise.resolve(inputs.value),
    });
    return {
      entries: toQueueEntries(queue),
      incomplete: bot === null || crmAttentionIssue(bot.issue) !== undefined,
    };
  }

  const [pending, birthdays, vehicles] = results;
  const events: CalendarEvent[] = [];
  const estimatedVerifications: EstimatedVerification[] = [];
  const failed: CalendarKind[] = [];
  if (pending.status === 'rejected' || pending.value.incomplete) failed.push('attention');
  if (birthdays.status === 'fulfilled') {
    for (const person of birthdays.value) {
      const date = birthdayInMonth(person.birth_date, month);
      if (date === null) continue;
      events.push({
        id: `birthday:${person.id}`,
        kind: 'birthday',
        date,
        title: person.name,
        detail: 'Cumpleaños',
        action: { contactId: person.id, tab: 'datos' },
      });
    }
  } else {
    failed.push('birthday');
  }
  if (vehicles.status === 'fulfilled') {
    for (const car of vehicles.value) {
      const label = vehicleLabel({ ...car, description: car.sub_brand ?? car.description });
      const owner = car.contacts?.name ?? '';
      const title = owner !== '' ? owner : label !== '' ? label : 'Auto';
      const action =
        car.contact_id === null ? null : { contactId: car.contact_id, tab: 'datos' as const };
      if (car.verification_due_on === null) {
        const period = estimatedVerificationPeriod(month, car.plates, car.circulation_state);
        if (period !== null) {
          estimatedVerifications.push({
            id: car.id,
            contactId: car.contact_id,
            title,
            vehicle: owner !== '' ? label : '',
            period: period.label,
          });
          if (action !== null && calendarMonth(period.reminderOn) === month) {
            events.push({
              id: `verification-reminder:${car.id}`,
              kind: 'verification',
              date: period.reminderOn,
              title,
              detail: ['Avisar de verificación', period.label, label].filter(Boolean).join(' · '),
              action,
            });
          }
        }
        continue;
      }
      if (calendarMonth(car.verification_due_on) !== month) continue;
      events.push({
        id: `verification:${car.id}`,
        kind: 'verification',
        date: car.verification_due_on,
        title,
        detail: owner !== '' && label !== '' ? `Verificación · ${label}` : 'Verificación vehicular',
        action,
      });
    }
  } else {
    failed.push('verification');
  }
  if (failed.length > 0) logger.warn('calendar_incomplete', { failed });
  return {
    month,
    today,
    events,
    estimatedVerifications: estimatedVerifications.sort((a, b) =>
      a.title.localeCompare(b.title, 'es-MX'),
    ),
    queueEntries: pending.status === 'fulfilled' ? pending.value.entries : [],
    failed,
    path: `${paths.base}/calendario`,
  };
}
