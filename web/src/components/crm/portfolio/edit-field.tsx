'use client';

// One field of a person, car or policy: it looks like text, a click edits it and it saves by itself.
// Every change still lands in field_changes (who, when, old value).
import type { JSX } from 'react';
import { isLong, parseFieldValue, showValue, type FieldDef } from '@/lib/crm/portfolio-fields';
import { useContactEditing, type RowTarget } from '../contact-editing';
import { DateProp, SelectProp, TextProp } from '../props';

const asInput = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : typeof value === 'number' || typeof value === 'boolean'
      ? String(value)
      : '';

/** A typed number as it reads once saved ("1000" → "$1,000.00"); text it can't parse stays as typed. */
export function shownNumber(def: FieldDef, raw: string): string {
  const parsed = parseFieldValue(def, raw);
  return parsed.ok ? showValue(def, parsed.value) : raw;
}

export function FieldRow(props: {
  def: FieldDef;
  value: unknown;
  target: RowTarget;
  suggestions?: readonly string[];
}): JSX.Element {
  const { def, value, target } = props;
  const editing = useContactEditing();
  const commit = (raw: string) => editing.saveRow(target, def.field, raw);
  if (def.kind === 'date')
    return (
      <DateProp
        label={def.label}
        value={typeof value === 'string' ? value : null}
        disabled={editing.blocked}
        commit={commit}
      />
    );
  if (def.kind === 'select' || def.kind === 'bool')
    return (
      <SelectProp
        label={def.label}
        value={asInput(value)}
        options={[
          { value: '', label: '—' },
          ...(def.options ?? []).map(([v, label]) => ({ value: v, label })),
        ]}
        disabled={editing.blocked}
        commit={commit}
      />
    );
  return (
    <TextProp
      label={def.label}
      // Money reads as money ($13,176.23); the parser takes it back as a number.
      value={def.kind === 'number' ? showValue(def, value) : asInput(value)}
      placeholder="—"
      maxLength={def.max ?? 200}
      multiline={isLong(def)}
      disabled={editing.blocked}
      commit={commit}
      {...(def.kind === 'number' ? { format: (raw: string) => shownNumber(def, raw) } : {})}
      {...(props.suggestions === undefined ? {} : { suggestions: props.suggestions })}
    />
  );
}

/** A plain input for the add forms (new car, new policy). */
export function FieldInput(props: {
  def: FieldDef;
  value: string;
  onChange: (v: string) => void;
}): JSX.Element {
  const cls = 'w-full rounded-md border border-neutral-300 px-3 py-2 text-sm';
  if (props.def.kind === 'select' || props.def.kind === 'bool')
    return (
      <select
        className={cls}
        value={props.value}
        onChange={(e) => {
          props.onChange(e.target.value);
        }}
      >
        <option value="">—</option>
        {props.def.options?.map(([v, label]) => (
          <option key={v} value={v}>
            {label}
          </option>
        ))}
      </select>
    );
  return (
    <input
      className={cls}
      type={props.def.kind === 'date' ? 'date' : 'text'}
      inputMode={props.def.kind === 'number' ? 'decimal' : undefined}
      maxLength={props.def.max}
      value={props.value}
      onChange={(e) => {
        props.onChange(e.target.value);
      }}
    />
  );
}
