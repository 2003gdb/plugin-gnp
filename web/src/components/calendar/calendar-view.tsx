'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, useTransition, type JSX, type ReactNode } from 'react';
import {
  attentionCalendarEvents,
  calendarDate,
  calendarMonth,
  nextCalendarMonth,
  type CalendarEvent,
  type CalendarKind,
} from '@/lib/crm/agent-calendar';
import { addCalendarDays } from '@/lib/crm/carrier-calendar';
import { ChevronIcon } from '@/components/crm/icons';
import { applyFollowupStatus, type QueueEntry } from '@/components/crm/attention-v2/helpers';
import { useClientPanel, type ClientPanelProps } from '@/components/crm/use-client-panel';
import { listPaths } from '@/lib/crm/list-query';
import type { EstimatedVerification } from '@/lib/crm/vehicle-verification';
import type { CalendarEventHandlers } from './calendar-event-control';
import type { WhatsAppTemplate } from '@/lib/whatsapp/message-template';
import { DayAgenda } from './calendar-day-agenda';
import { kindIds, kinds } from './calendar-event-style';
import { CalendarGrid } from './calendar-grid';
import { VerificationPeriods } from './verification-periods';

const monthFormat = new Intl.DateTimeFormat('es-MX', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const control =
  'press inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md border border-neutral-200 px-2.5 text-sm font-medium text-neutral-700 hover:bg-neutral-50 focus-visible:outline-2 focus-visible:outline-blue-600';
interface CalendarProps {
  readonly month: string;
  readonly today: string;
  readonly events: readonly CalendarEvent[];
  readonly estimatedVerifications: readonly EstimatedVerification[];
  readonly failed: readonly CalendarKind[];
  readonly path: string;
  readonly queueEntries: readonly QueueEntry[];
  readonly clientPanel: ClientPanelProps;
  readonly whatsappTemplates: readonly WhatsAppTemplate[];
}

export function CalendarView({
  month,
  today,
  events,
  estimatedVerifications,
  failed,
  path,
  queueEntries,
  clientPanel,
  whatsappTemplates,
}: CalendarProps): JSX.Element {
  const [filter, setFilter] = useState<CalendarKind | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const router = useRouter();
  const [refreshing, refresh] = useTransition();
  const [queue, setQueue] = useState({ source: queueEntries, entries: queueEntries });
  if (queue.source !== queueEntries) setQueue({ source: queueEntries, entries: queueEntries });
  const client = useClientPanel({
    ...clientPanel,
    reusePrefetch: true,
    queueEntries: queue.entries,
    onFollowupChange: (patch) => {
      setQueue((current) => ({ ...current, entries: applyFollowupStatus(current.entries, patch) }));
    },
    onSaved: () => {
      router.refresh();
    },
  });
  const attention = useMemo(
    () =>
      attentionCalendarEvents(queue.entries, today, {
        paths: listPaths(clientPanel.viewAs),
        templates: whatsappTemplates,
      }),
    [queue.entries, today, clientPanel.viewAs, whatsappTemplates],
  );
  const handlers: CalendarEventHandlers = {
    prefetch: client.prefetch,
    open: ({ action, date, title }) => {
      if (action === null || !('contactId' in action)) return;
      setPicked(date);
      client.open(action.contactId, title, action);
    },
  };
  const selected =
    picked !== null && calendarMonth(picked) === month
      ? picked
      : calendarMonth(today) === month
        ? today
        : `${month}-01`;
  const eventsByDay = new Map<string, CalendarEvent[]>();
  for (const event of [...attention, ...events]) {
    if (calendarMonth(event.date) !== month) continue;
    if (filter !== null && event.kind !== filter) continue;
    const dayEvents = eventsByDay.get(event.date);
    if (dayEvents === undefined) eventsByDay.set(event.date, [event]);
    else dayEvents.push(event);
  }

  return (
    <div className="@container flex flex-col md:h-full">
      <CalendarHeader
        {...{ month, today, path, filter, setFilter }}
        resetDay={() => {
          setPicked(today);
        }}
      />
      {failed.length === 0 ? null : (
        <div
          role="status"
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-amber-100 bg-amber-50 px-4 py-2 text-sm text-amber-900 sm:px-5"
        >
          <p>Datos incompletos en {failed.map((kind) => kinds[kind].label).join(', ')}.</p>
          <button
            type="button"
            disabled={refreshing}
            className="min-h-8 rounded px-2 font-medium underline underline-offset-2 disabled:opacity-60"
            onClick={() => {
              refresh(() => {
                router.refresh();
              });
            }}
          >
            {refreshing ? 'Cargando…' : 'Reintentar'}
          </button>
        </div>
      )}
      <div className="grid min-h-0 grid-cols-[minmax(0,1fr)] @min-[920px]:flex-1 @min-[920px]:grid-cols-[minmax(0,1fr)_17rem] @min-[920px]:grid-rows-[minmax(0,1fr)]">
        <CalendarGrid {...{ month, today, selected, eventsByDay, handlers }} choose={setPicked} />
        <DayAgenda date={selected} events={eventsByDay.get(selected) ?? []} handlers={handlers}>
          {filter === 'verification' && !failed.includes('verification') ? (
            <VerificationPeriods
              periods={estimatedVerifications}
              openClient={(contactId, title) => { client.open(contactId, title, { tab: 'datos' }); }}
              prefetchClient={client.prefetch}
            />
          ) : null}
        </DayAgenda>
      </div>
      {client.panel}
    </div>
  );
}

function CalendarHeader({
  month,
  today,
  path,
  filter,
  setFilter,
  resetDay,
}: Pick<CalendarProps, 'month' | 'today' | 'path'> & {
  filter: CalendarKind | null;
  setFilter: (kind: CalendarKind | null) => void;
  resetDay: () => void;
}): JSX.Element {
  const previous = calendarMonth(addCalendarDays(`${month}-01`, -1));
  const next = nextCalendarMonth(month);
  return (
    <header className="shrink-0 space-y-4 border-b border-neutral-200/80 px-4 py-4 sm:px-5 sm:pt-5">
      <h1 className="text-lg font-semibold text-neutral-900">Calendario</h1>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1">
            <Link
              href={`${path}?mes=${previous}`}
              scroll={false}
              className={control}
              aria-label="Mes anterior"
            >
              <span className="rotate-180">
                <ChevronIcon />
              </span>
            </Link>
            <Link
              href={`${path}?mes=${next}`}
              scroll={false}
              className={control}
              aria-label="Mes siguiente"
            >
              <ChevronIcon />
            </Link>
          </div>
          <h2
            id="calendar-month"
            className="text-sm font-semibold text-neutral-900 first-letter:uppercase"
          >
            {monthFormat.format(calendarDate(`${month}-01`))}
          </h2>
          {calendarMonth(today) === month ? (
            <button type="button" className={control} onClick={resetDay}>
              Hoy
            </button>
          ) : (
            <Link href={path} scroll={false} className={control} onClick={resetDay}>
              Hoy
            </Link>
          )}
        </div>
        <div
          role="group"
          aria-label="Tipo de evento"
          className="flex flex-wrap items-center gap-1 sm:gap-1.5"
        >
          <FilterButton
            active={filter === null}
            onClick={() => {
              setFilter(null);
            }}
          >
            Todo
          </FilterButton>
          {kindIds.map((kind) => {
            const { label, Icon, color } = kinds[kind];
            return (
              <FilterButton
                key={kind}
                active={filter === kind}
                onClick={() => {
                  setFilter(kind);
                }}
              >
                <span className={color}>
                  <Icon />
                </span>
                {label}
              </FilterButton>
            );
          })}
        </div>
      </div>
    </header>
  );
}

function FilterButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`${control} max-sm:gap-1 max-sm:px-1.5 max-sm:text-xs max-sm:[&_svg]:size-3.5 ${active ? 'border-neutral-400 bg-neutral-100 text-neutral-900' : ''}`}
    >
      {children}
    </button>
  );
}
