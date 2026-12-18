'use client';

// One field of a person, car or policy, picked by its type: text, amount, select or date. It is
// controlled, so the card (autosave) and the new client / new policy review (draft) show the same
// inputs and only differ in what they do with a change.
import type { JSX, ReactNode } from 'react';
import {
  isLong,
  isMoney,
  isRequired,
  isTall,
  parseFieldValue,
  showValue,
  type FieldDef,
} from '@/lib/crm/portfolio-fields';
import { choiceLabel } from '@/lib/crm/common-options';
import { ChoiceInput } from './choice-input';
import { DateInput } from './date-input';
import { ControlBox, PropRow } from './field';
import { SelectInput } from './select-input';
import { TextInput } from './text-input';

/** `typing` saves a moment after the last key; `pick` (a choice or a date) saves at once. */
export type ChangeKind = 'typing' | 'pick';

const MONEY_SIGN = '$';

/** A typed number as it reads once saved ("1000" → "$1,000.00"); text it can't parse stays as typed. */
export function shownNumber(def: FieldDef, raw: string): string {
  const parsed = parseFieldValue(def, raw);
  return parsed.ok ? showValue(def, parsed.value) : raw;
}

/** The value as the input holds it: amounts without their sign, which is drawn outside the box. */
export function inputText(def: FieldDef, stored: unknown): string {
  if (def.kind === 'number') {
    const shown = showValue(def, stored);
    return isMoney(def) ? shown.replaceAll(MONEY_SIGN, '') : shown;
  }
  return typeof stored === 'string'
    ? stored
    : typeof stored === 'number' || typeof stored === 'boolean'
      ? String(stored)
      : '';
}

/** What a typed value turns into once the field is left (an amount reads "1,000.00"). */
export function settledText(def: FieldDef, raw: string): string {
  if (def.kind !== 'number') return raw;
  const shown = shownNumber(def, raw);
  return isMoney(def) ? shown.replaceAll(MONEY_SIGN, '') : shown;
}

export function FieldControl(props: {
  def: FieldDef;
  value: string;
  onChange: (value: string, kind: ChangeKind) => void;
  onBlur?: (() => void) | undefined;
  stacked?: boolean | undefined;
  /** A short flag after the label. */
  mark?: ReactNode;
  /** The label is already on screen: only the boxed control. */
  bare?: boolean | undefined;
  disabled?: boolean | undefined;
  suggestions?: readonly string[] | undefined;
  /** Common answers of a text field: shown as a drop-down with "Otro" to write another. */
  choices?: readonly string[] | undefined;
  dirty?: boolean | undefined;
}): JSX.Element {
  const { def, value } = props;
  const pick = (next: string): void => {
    props.onChange(next, 'pick');
  };
  const frame = (control: JSX.Element): JSX.Element =>
    props.bare === true ? (
      <ControlBox>{control}</ControlBox>
    ) : (
      <PropRow label={def.label} stacked={props.stacked} mark={props.mark}>
        {control}
      </PropRow>
    );
  if (def.kind === 'date')
    return frame(
      <DateInput label={def.label} value={value} disabled={props.disabled} onChange={pick} />,
    );
  if (def.kind === 'select' || def.kind === 'bool')
    return frame(
      <SelectInput
        label={def.label}
        value={value}
        disabled={props.disabled}
        dirty={props.dirty}
        options={[
          // A not-null column offers no blank once it has a value; a new record still starts blank.
          ...(isRequired(def) && value !== '' ? [] : [{ value: '', label: '—' }]),
          ...(def.options ?? []).map(([option, label]) => ({ value: option, label })),
        ]}
        onChange={pick}
      />,
    );
  if (props.choices !== undefined && def.kind === 'text')
    return frame(
      <ChoiceInput
        label={def.label}
        value={value}
        choices={props.choices}
        labelOf={(choice) => choiceLabel(def.field, choice)}
        disabled={props.disabled}
        dirty={props.dirty}
        onChange={props.onChange}
        onBlur={props.onBlur}
      />,
    );
  const money = isMoney(def);
  return frame(
    <TextInput
      label={def.label}
      value={value}
      prefix={money ? MONEY_SIGN : undefined}
      inputMode={def.kind === 'number' ? 'decimal' : undefined}
      placeholder="—"
      maxLength={def.max ?? 200}
      multiline={isLong(def)}
      tall={isTall(def)}
      disabled={props.disabled}
      suggestions={props.suggestions}
      dirty={props.dirty}
      onChange={(next) => {
        props.onChange(next, 'typing');
      }}
      onBlur={props.onBlur}
    />,
  );
}
