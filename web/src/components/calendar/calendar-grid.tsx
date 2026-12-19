import type { JSX, KeyboardEvent } from 'react';
import { calendarDate, calendarGrid, type CalendarEvent } from '@/lib/crm/agent-calendar';
import { addCalendarDays } from '@/lib/crm/carrier-calendar';
import { CalendarEventControl, type CalendarEventHandlers } from './calendar-event-control';
import { calendarEventStyle, dayFormat, kindIds } from './calendar-event-style';
import styles from './calendar-grid.module.css';

const weekdays = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as const;
const daySteps: Readonly<Record<string, number>> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
  ArrowDown: 7,
};

export function CalendarGrid({
  month,
  today,
  selected,
  eventsByDay,
  choose,
  handlers,
}: {
  month: string;
  today: string;
  selected: string;
  eventsByDay: ReadonlyMap<string, readonly CalendarEvent[]>;
  choose: (date: string) => void;
  handlers: CalendarEventHandlers;
}): JSX.Element {
  const days = calendarGrid(month);
  const weeks = days.length / 7;

  function moveDay(event: KeyboardEvent<HTMLButtonElement>, date: string): void {
    const step = daySteps[event.key];
    if (step === undefined) return;
    const nextDay = addCalendarDays(date, step);
    const target = event.currentTarget
      .closest('table')
      ?.querySelector<HTMLButtonElement>(`button[data-date="${nextDay}"]`);
    event.preventDefault();
    if (target === undefined || target === null) return;
    choose(nextDay);
    target.focus();
  }

  return (
    <table
      role="table"
      aria-labelledby="calendar-month"
      className="grid h-[clamp(20rem,48dvh,28rem)] min-h-0 min-w-0 @min-[600px]:h-[clamp(24rem,65dvh,36rem)] @min-[920px]:h-full"
      style={{ gridTemplateRows: `auto repeat(${String(weeks)}, minmax(0, 1fr))` }}
    >
      <thead role="rowgroup" className="contents">
        <tr
          role="row"
          className="grid grid-cols-7 bg-neutral-50/70 text-xs font-medium text-neutral-600"
        >
          {weekdays.map((day) => (
            <th key={day} role="columnheader" scope="col" className="py-2.5">
              {day}
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup" className="contents">
        {Array.from({ length: weeks }, (_, week) => (
          <tr key={week} role="row" className="grid min-h-0 grid-cols-7">
            {days.slice(week * 7, week * 7 + 7).map((date, index) => (
              <td
                key={index}
                role="cell"
                className={`relative min-w-0 border-t border-r border-neutral-200/80 p-0 last:border-r-0 ${styles['day'] ?? ''} ${date === null ? 'bg-neutral-50/50' : ''}`}
              >
                {date === null ? null : (
                  <CalendarDay
                    date={date}
                    events={eventsByDay.get(date) ?? []}
                    selected={date === selected}
                    today={date === today}
                    choose={choose}
                    move={moveDay}
                    handlers={handlers}
                  />
                )}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function CalendarDay({
  date,
  events,
  selected,
  today,
  choose,
  move,
  handlers,
}: {
  date: string;
  events: readonly CalendarEvent[];
  selected: boolean;
  today: boolean;
  choose: (date: string) => void;
  move: (event: KeyboardEvent<HTMLButtonElement>, date: string) => void;
  handlers: CalendarEventHandlers;
}) {
  return (
    <div className={`absolute inset-0 ${selected ? 'bg-blue-50/80' : 'hover:bg-neutral-50'}`}>
      <button
        type="button"
        tabIndex={selected ? 0 : -1}
        aria-current={today ? 'date' : undefined}
        aria-pressed={selected}
        aria-label={`${dayFormat.format(calendarDate(date))}, ${String(events.length)} ${events.length === 1 ? 'evento' : 'eventos'}`}
        data-date={date}
        onClick={() => {
          choose(date);
        }}
        onKeyDown={(event) => {
          move(event, date);
        }}
        className="absolute inset-0 flex flex-col items-center gap-0.5 p-1 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600 @min-[600px]:items-stretch @min-[600px]:px-1.5"
      >
        <span
          className={`grid size-6 shrink-0 place-items-center rounded-md text-xs font-medium tabular-nums ${today ? 'bg-blue-700 text-white' : 'text-neutral-700'}`}
        >
          {Number(date.slice(-2))}
        </span>
        <span
          aria-hidden
          className={`flex max-w-full flex-wrap justify-center gap-px ${styles['summary'] ?? ''}`}
        >
          {kindIds.map((kind) => {
            const event = events.find((candidate) => candidate.kind === kind);
            if (event === undefined) return null;
            const { Icon, color } = calendarEventStyle(event);
            return (
              <span key={kind} className={`[&_svg]:size-[11px] ${color}`}>
                <Icon />
              </span>
            );
          })}
        </span>
      </button>
      <div
        className={`pointer-events-none absolute inset-x-0 top-7 min-w-0 space-y-0.5 px-1.5 ${styles['events'] ?? ''}`}
      >
        {events.slice(0, 2).map((event, index) => {
          const { Icon, color, fill } = calendarEventStyle(event);
          return (
            <CalendarEventControl
              key={event.id}
              event={event}
              handlers={handlers}
              tabIndex={selected ? undefined : -1}
              className={`min-w-0 items-center gap-1 rounded px-1 py-0.5 text-xs hover:brightness-95 ${index === 0 ? 'flex' : (styles['secondEvent'] ?? '')} ${color} ${fill}`}
            >
              <span className="shrink-0 [&_svg]:size-3">
                <Icon />
              </span>
              <span
                className={`truncate ${event.kind === 'attention' && event.group === 'done' ? 'line-through' : ''}`}
              >
                {event.title}
              </span>
            </CalendarEventControl>
          );
        })}
        {events.length > 1 ? (
          <span className={`block px-1 text-xs text-neutral-600 ${styles['moreAfterOne'] ?? ''}`}>
            +{events.length - 1} más
          </span>
        ) : null}
        {events.length > 2 ? (
          <span className={`px-1 text-xs text-neutral-600 ${styles['moreAfterTwo'] ?? ''}`}>
            +{events.length - 2} más
          </span>
        ) : null}
      </div>
    </div>
  );
}
