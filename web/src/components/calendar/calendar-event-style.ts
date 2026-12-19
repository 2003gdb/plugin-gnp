import { CarIcon, ClockIcon, GiftIcon } from '@/components/crm/icons';
import type { CalendarEvent } from '@/lib/crm/agent-calendar';

export const kinds = {
  attention: {
    label: 'Por atender',
    Icon: ClockIcon,
    color: 'text-amber-800',
    fill: 'bg-amber-50',
  },
  birthday: { label: 'Cumpleaños', Icon: GiftIcon, color: 'text-violet-800', fill: 'bg-violet-50' },
  verification: {
    label: 'Verificación',
    Icon: CarIcon,
    color: 'text-teal-800',
    fill: 'bg-teal-50',
  },
} as const;

const attentionColors = {
  urgent: { color: 'text-red-800', fill: 'bg-red-50' },
  next: { color: 'text-amber-800', fill: 'bg-amber-50' },
  cancelled: { color: 'text-red-800', fill: 'bg-red-50' },
  contacted: { color: 'text-sky-800', fill: 'bg-sky-50' },
  done: { color: 'text-emerald-800', fill: 'bg-emerald-50' },
} as const;

export function calendarEventStyle(event: CalendarEvent): {
  readonly Icon: typeof ClockIcon;
  readonly color: string;
  readonly fill: string;
} {
  const style = kinds[event.kind];
  return event.kind === 'attention' ? { ...style, ...attentionColors[event.group] } : style;
}

export const kindIds = ['attention', 'birthday', 'verification'] as const;
export const dayFormat = new Intl.DateTimeFormat('es-MX', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});
