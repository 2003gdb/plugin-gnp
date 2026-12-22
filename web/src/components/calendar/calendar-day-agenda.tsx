import { useState, type JSX, type ReactNode } from 'react';
import { AttentionGroup } from '@/components/crm/attention-v2/attention-group';
import {
  ATTENTION_GROUPS,
  type AttentionGroupKey,
} from '@/components/crm/attention-v2/attention-groups';
import {
  AttentionPriorityGlyph,
  AttentionStatusTag,
} from '@/components/crm/attention-v2/attention-status-tag';
import { ChevronIcon, WhatsAppIcon } from '@/components/crm/icons';
import { calendarDate, type CalendarEvent } from '@/lib/crm/agent-calendar';
import { CalendarEventControl, type CalendarEventHandlers } from './calendar-event-control';
import { dayFormat, kinds } from './calendar-event-style';

export function DayAgenda({
  date,
  events,
  handlers,
  children,
}: {
  date: string;
  events: readonly CalendarEvent[];
  handlers: CalendarEventHandlers;
  children?: ReactNode;
}): JSX.Element {
  const [openGroups, setOpenGroups] = useState<Partial<Record<AttentionGroupKey, boolean>>>({});
  const occasions = events.filter((event) => event.kind !== 'attention');
  return (
    <section
      aria-labelledby="calendar-day"
      className="flex min-h-0 min-w-0 flex-col border-t border-neutral-200/80 @min-[920px]:border-t-0 @min-[920px]:border-l"
    >
      <h2
        id="calendar-day"
        className="shrink-0 px-4 py-3 text-sm font-semibold text-neutral-900 first-letter:uppercase"
      >
        {dayFormat.format(calendarDate(date))}
      </h2>
      <div
        key={date}
        role="region"
        aria-labelledby="calendar-day"
        tabIndex={
          events.length > 0 || (children !== undefined && children !== null) ? 0 : undefined
        }
        className="min-h-0 max-h-[60dvh] overflow-y-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600 @min-[920px]:max-h-none @min-[920px]:flex-1 @min-[920px]:overscroll-contain"
      >
        {events.length === 0 ? (
          <p className="px-4 pb-4 text-sm text-neutral-600">Sin eventos para este día.</p>
        ) : null}
        {ATTENTION_GROUPS.map(({ key, title, description }) => {
          const group = events.filter((event) => event.kind === 'attention' && event.group === key);
          if (group.length === 0) return null;
          const open = openGroups[key] ?? key !== 'done';
          return (
            <AttentionGroup
              key={key}
              title={title}
              description={description}
              count={group.length}
              open={open}
              onToggle={() => {
                setOpenGroups((groups) => ({ ...groups, [key]: !open }));
              }}
            >
              <AgendaRows events={group} handlers={handlers} />
            </AttentionGroup>
          );
        })}
        {occasions.length > 0 ? <AgendaRows events={occasions} handlers={handlers} /> : null}
        {children}
      </div>
    </section>
  );
}

function AgendaRows({
  events,
  handlers,
}: {
  events: readonly CalendarEvent[];
  handlers: CalendarEventHandlers;
}): JSX.Element {
  return (
    <ul className="divide-y divide-neutral-100 border-b border-neutral-100">
      {events.map((event) => (
        <li key={event.id} className="flex items-start hover:bg-neutral-50">
          <CalendarEventControl
            event={event}
            handlers={handlers}
            className={`flex min-w-0 flex-1 items-start gap-2.5 py-2.5 pl-4 text-sm ${event.whatsappUrl === null ? 'pr-4' : 'pr-1'}`}
          >
            <AgendaEvent event={event} />
            {event.action === null ? null : (
              <span className="mt-1 shrink-0 text-neutral-500">
                <ChevronIcon />
              </span>
            )}
          </CalendarEventControl>
          {event.whatsappUrl === null ? null : (
            <a
              href={event.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Escribir por WhatsApp a ${event.title}`}
              title="WhatsApp"
              className="mt-1.5 mr-2 grid size-8 shrink-0 place-items-center rounded-md text-neutral-500 hover:bg-emerald-50 hover:text-emerald-700 focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              <WhatsAppIcon />
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}

function AgendaEvent({ event }: { event: CalendarEvent }): JSX.Element {
  if (event.kind === 'attention') {
    return (
      <>
        <span className="mt-0.5 shrink-0">
          <AttentionPriorityGlyph entry={event.entry} />
        </span>
        <span className="min-w-0 flex-1">
          <span
            className={`block break-words text-[13.5px] font-medium ${event.group === 'done' ? 'text-neutral-500 line-through' : 'text-neutral-900'}`}
          >
            {event.title}
          </span>
          <span className="mt-0.5 block">
            <AttentionStatusTag entry={event.entry} insideButton />
          </span>
        </span>
      </>
    );
  }
  const { Icon, color, fill } = kinds[event.kind];
  return (
    <>
      <span
        className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-md ${color} ${fill}`}
      >
        <Icon />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium break-words text-neutral-900">{event.title}</span>
        <span className="mt-0.5 block text-xs break-words text-neutral-600">{event.detail}</span>
      </span>
    </>
  );
}
