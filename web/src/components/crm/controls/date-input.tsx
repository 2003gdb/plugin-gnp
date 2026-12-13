'use client';

// The one date input of the CRM: type it (slashes appear by themselves) or pick it in a calendar.
// It is controlled and gives back a calendar day as "YYYY-MM-DD" ("" when cleared).
import { DayPicker, type ClassNames, type Labels } from '@daypicker/react';
import { es } from '@daypicker/react/locale';
import { useId, useLayoutEffect, useRef, useState, type JSX } from 'react';
import { mexicoToday } from '@/lib/crm/carrier-status';
import { CalendarIcon } from '../icons';
import { formatShortDateMx } from '../portfolio/policy-receipts';
import { CONTROL, SelectWithChevron } from './field';

/** A policy date is a calendar day, independent of the browser's time zone. */
export function toPolicyDate(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function fromPolicyDate(value: string): Date | undefined {
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) || toPolicyDate(date) !== value ? undefined : date;
}

export function parseTypedPolicyDate(value: string): string | undefined {
  const text = value.trim();
  if (text === '') return '';
  const parts =
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/u.exec(text) ?? /^(\d{2})(\d{2})(\d{4})$/u.exec(text);
  const [, day = '', month = '', year = ''] = parts ?? [];
  const iso = parts === null ? text : `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(iso) || iso.startsWith('0000-')) return undefined;
  return fromPolicyDate(iso) === undefined ? undefined : iso;
}

export function formatPolicyDateDraft(value: string): string {
  if (!/^[\d/]+$/u.test(value)) return value;
  return value.replace(/^(\d{2})(?=\d)/u, '$1/').replace(/^(\d{2}\/\d{2})(?=\d)/u, '$1/');
}

function positionCalendar(trigger: HTMLElement, panel: HTMLDivElement): void {
  const anchor = trigger.getBoundingClientRect();
  const inset = 8;
  const gap = 6;
  const viewportWidth = document.documentElement.clientWidth;
  const viewportHeight = document.documentElement.clientHeight;
  const below = viewportHeight - anchor.bottom - gap;
  const above = anchor.top - gap;
  const placeAbove = below < panel.offsetHeight + inset && above > below;
  const x = Math.min(anchor.left, viewportWidth - panel.offsetWidth - inset);
  const y = placeAbove ? above - panel.offsetHeight : anchor.bottom + gap;
  panel.style.left = `${Math.max(inset, x).toString()}px`;
  panel.style.top = `${Math.max(inset, Math.min(y, viewportHeight - panel.offsetHeight - inset)).toString()}px`;
}

const ACTION =
  'rounded-md text-neutral-700 hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-neutral-700 disabled:opacity-40 aria-disabled:opacity-40';
const ARROW = `absolute top-0 inline-flex size-8 items-center justify-center ${ACTION} [&_svg]:size-3.5 [&_svg]:fill-current`;
const CALENDAR_CLASSES: Partial<ClassNames> = {
  root: 'relative text-sm',
  button_previous: `${ARROW} left-0`,
  button_next: `${ARROW} right-0`,
  month: 'w-full',
  month_caption: 'mb-2 flex h-8 items-center justify-center px-8',
  dropdowns: 'flex min-w-0 items-center gap-1',
  dropdown_root: 'min-w-0',
  dropdown: `h-8 cursor-pointer border border-neutral-200 bg-white pl-2 text-xs font-medium capitalize ${ACTION}`,
  caption_label: 'sr-only',
  month_grid: 'w-full table-fixed text-center',
  weekday: 'pb-1 text-xs font-medium capitalize text-neutral-500',
  day_button: `aspect-square w-full text-sm tabular-nums ${ACTION}`,
  today:
    '[&>button]:font-semibold [&>button]:ring-1 [&>button]:ring-inset [&>button]:ring-neutral-300',
  selected:
    '[&>button]:bg-neutral-900 [&>button]:font-semibold [&>button]:text-white [&>button:hover]:bg-neutral-800',
};

const FULL_DATE = new Intl.DateTimeFormat('es-MX', { dateStyle: 'full' });
const CALENDAR_LABELS: Partial<Labels> = {
  labelDayButton: (date, modifiers) =>
    `${modifiers['today'] === true ? 'Hoy, ' : ''}${FULL_DATE.format(date)}`,
  labelPrevious: () => 'Mes anterior',
  labelNext: () => 'Mes siguiente',
  labelMonthDropdown: () => 'Mes',
  labelYearDropdown: () => 'Año',
};

export function DateInput({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  /** "YYYY-MM-DD", or "" when empty. */
  value: string;
  disabled?: boolean | undefined;
  onChange: (value: string) => void;
}): JSX.Element {
  const panelId = useId();
  const field = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const nextCaret = useRef<number | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const selected = fromPolicyDate(value);
  const today = fromPolicyDate(mexicoToday()) ?? new Date();
  const earliestYear = Math.min(1900, selected?.getFullYear() ?? 1900);

  useLayoutEffect(() => {
    const caret = nextCaret.current;
    nextCaret.current = null;
    if (caret !== null) input.current?.setSelectionRange(caret, caret);
  }, [draft]);

  useLayoutEffect(() => {
    const anchor = field.current;
    const popup = panel.current;
    if (!open || anchor === null || popup === null) return;
    const reposition = () => {
      positionCalendar(anchor, popup);
    };
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting === false) popup.hidePopover();
    });
    observer.observe(anchor);
    reposition();
    window.addEventListener('scroll', reposition, true);
    window.addEventListener('resize', reposition);
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', reposition, true);
      window.removeEventListener('resize', reposition);
    };
  }, [open]);

  function close(): void {
    panel.current?.hidePopover();
    trigger.current?.focus({ preventScroll: true });
  }

  function save(next: string): void {
    setDraft(null);
    if (next !== value) onChange(next);
  }

  function choose(next: string): void {
    save(next);
    close();
  }

  // An invalid date puts the previous value back, without an error.
  function finishTyping(): void {
    if (draft === null) return;
    save(parseTypedPolicyDate(draft) ?? value);
  }

  const shownDate = formatShortDateMx(selected === undefined ? null : value) ?? '';
  const editableDate = selected === undefined ? '' : value.split('-').reverse().join('/');
  return (
    <>
      <div ref={field} className="flex min-h-8 items-stretch rounded-md text-neutral-900">
        <input
          ref={input}
          type="text"
          aria-label={label}
          data-policy-edit-dirty={draft !== null && draft !== editableDate}
          autoComplete="off"
          inputMode="numeric"
          disabled={disabled}
          placeholder="DD/MM/AAAA"
          value={draft ?? shownDate}
          onFocus={() => {
            if (draft === null) setDraft(editableDate);
          }}
          onChange={(event) => {
            const { value: typed, selectionStart } = event.currentTarget;
            const formatted = formatPolicyDateDraft(typed);
            if (formatted !== typed && selectionStart !== null) {
              const caret = formatPolicyDateDraft(typed.slice(0, selectionStart)).length;
              if (formatted === draft) {
                event.currentTarget.value = formatted;
                event.currentTarget.setSelectionRange(caret, caret);
              } else {
                nextCaret.current = caret;
              }
            }
            setDraft(formatted);
          }}
          onBlur={finishTyping}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              event.currentTarget.blur();
            } else if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              setDraft(editableDate);
            }
          }}
          className={`${CONTROL} min-w-0 flex-1 tabular-nums`}
        />
        <button
          ref={trigger}
          type="button"
          disabled={disabled}
          popoverTarget={panelId}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={`Abrir calendario · ${label}`}
          className={`flex w-9 shrink-0 items-center justify-center ${ACTION}`}
        >
          <CalendarIcon />
        </button>
      </div>
      <div
        ref={panel}
        id={panelId}
        role="dialog"
        aria-label={label}
        popover="auto"
        tabIndex={-1}
        lang="es-MX"
        onToggle={(event) => {
          setOpen(event.newState === 'open');
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return;
          event.preventDefault();
          event.stopPropagation();
          close();
        }}
        className={`fixed inset-auto m-0 max-h-[calc(100dvh-1rem)] w-72 max-w-[calc(100vw-1rem)] overflow-auto rounded-xl border border-neutral-200 bg-white p-3 text-neutral-900 shadow-lg ${open ? '' : 'invisible'}`}
      >
        {open ? (
          <>
            <DayPicker
              autoFocus
              mode="single"
              required
              selected={selected}
              defaultMonth={selected ?? today}
              today={today}
              startMonth={fromPolicyDate(`${String(earliestYear).padStart(4, '0')}-01-01`)}
              endMonth={
                new Date(Math.max(today.getFullYear() + 50, selected?.getFullYear() ?? 0), 11, 31)
              }
              captionLayout="dropdown"
              navLayout="around"
              locale={es}
              labels={CALENDAR_LABELS}
              fixedWeeks
              components={{ Select: SelectWithChevron }}
              classNames={CALENDAR_CLASSES}
              onSelect={(date) => {
                choose(toPolicyDate(date));
              }}
            />
            <div className="mt-2 flex items-center justify-between gap-2 border-t border-neutral-100 pt-2 text-xs font-medium">
              <button
                type="button"
                className={`min-h-8 px-2 ${ACTION}`}
                onClick={() => {
                  choose(toPolicyDate(today));
                }}
              >
                Elegir hoy
              </button>
              <button
                type="button"
                disabled={value === ''}
                className={`min-h-8 px-2 ${ACTION}`}
                onClick={() => {
                  choose('');
                }}
              >
                Quitar fecha
              </button>
            </div>
          </>
        ) : null}
      </div>
    </>
  );
}
