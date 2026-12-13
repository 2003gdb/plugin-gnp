'use client';

// Property rows for the client panel: label on the left, an editable value on the right that looks
// like text until hovered or focused. Each one autosaves (see use-autosave.ts).
import { useState } from 'react';
import type { JSX } from 'react';
import { DateInput } from './controls/date-input';
import { PropRow } from './controls/field';
import { SelectInput } from './controls/select-input';
import { TextInput } from './controls/text-input';
import { useAutosave } from './use-autosave';

export { PropRow, SelectWithChevron } from './controls/field';

type Result = { ok: true } | { ok: false; error: string };

interface TextPropProps {
  label: string;
  value: string;
  commit: (value: string) => Promise<Result>;
  placeholder?: string;
  multiline?: boolean;
  inputMode?: 'numeric' | 'decimal' | undefined;
  prefix?: string | undefined;
  maxLength?: number;
  disabled?: boolean;
  stacked?: boolean | undefined;
  /** Values offered while typing (what César already wrote elsewhere). */
  suggestions?: readonly string[];
  /** How the value reads once the field is left (money as $1,000.00). */
  format?: (value: string) => string;
}

export function TextProp(props: TextPropProps): JSX.Element {
  const [value, setValue] = useState(props.value);
  const autosave = useAutosave(props.commit);
  return (
    <PropRow label={props.label} stacked={props.stacked}>
      <TextInput
        label={props.label}
        value={value}
        placeholder={props.placeholder}
        multiline={props.multiline}
        inputMode={props.inputMode}
        prefix={props.prefix}
        maxLength={props.maxLength}
        disabled={props.disabled}
        suggestions={props.suggestions}
        dirty={props.stacked === true ? value !== props.value : undefined}
        onChange={(next) => {
          setValue(next);
          autosave.schedule(next);
        }}
        onBlur={() => {
          autosave.flush();
          if (props.format !== undefined) setValue(props.format(value));
        }}
      />
    </PropRow>
  );
}

const CHIP = 'press rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset transition-colors';

/** One choice among a few, one click each; clicking the chosen one clears it. Saves at once. */
export function ChoiceProp(props: {
  label: string;
  value: string;
  options: readonly (readonly [string, string])[];
  commit: (value: string) => Promise<Result>;
  disabled?: boolean;
  /** Label above the choices, like the boxed fields of a form. */
  stacked?: boolean | undefined;
}): JSX.Element {
  const [value, setValue] = useState(props.value);
  const autosave = useAutosave(props.commit);
  const chips = (
    <div
      className={`flex flex-wrap gap-1.5 ${props.stacked === true ? 'px-2 py-1' : 'px-1 py-1.5'}`}
      role="group"
      aria-label={props.label}
    >
        {props.options.map(([option, text]) => {
          const on = value === option;
          return (
            <button
              key={option}
              type="button"
              aria-pressed={on}
              disabled={props.disabled}
              onClick={() => {
                const next = on ? '' : option;
                setValue(next);
                autosave.now(next);
              }}
              className={`${CHIP} ${on ? 'bg-neutral-900 text-white ring-neutral-900' : 'bg-white text-neutral-600 ring-neutral-200 hover:bg-neutral-50'}`}
            >
              {text}
            </button>
          );
        })}
    </div>
  );
  if (props.stacked === true)
    return (
      <div className="grid min-w-0 content-start gap-0.5">
        <span className="px-2 text-xs font-medium text-neutral-600">{props.label}</span>
        {chips}
      </div>
    );
  return <PropRow label={props.label}>{chips}</PropRow>;
}

interface SelectPropProps<T extends string> {
  label: string;
  disabled?: boolean;
  stacked?: boolean | undefined;
  value: T;
  options: readonly { value: T; label: string }[];
  commit: (value: T) => Promise<Result>;
}

export function SelectProp<T extends string>(props: SelectPropProps<T>): JSX.Element {
  const [value, setValue] = useState(props.value);
  const autosave = useAutosave(props.commit);
  return (
    <PropRow label={props.label} stacked={props.stacked}>
      <SelectInput
        label={props.label}
        disabled={props.disabled}
        value={value}
        options={props.options}
        onChange={(next) => {
          setValue(next);
          autosave.now(next);
        }}
      />
    </PropRow>
  );
}

export function DateProp({
  label,
  value: initial,
  commit,
  disabled,
  stacked,
}: {
  label: string;
  disabled?: boolean;
  stacked?: boolean | undefined;
  value: string | null;
  commit: (value: string) => Promise<Result>;
}): JSX.Element {
  const [value, setValue] = useState(initial ?? '');
  const autosave = useAutosave(commit);
  return (
    <PropRow label={label} stacked={stacked}>
      <DateInput
        label={label}
        disabled={disabled}
        value={value}
        onChange={(next) => {
          setValue(next);
          autosave.now(next);
        }}
      />
    </PropRow>
  );
}

export function ChipsProp<T extends string>({
  label,
  value: initial,
  options,
  commit,
  disabled,
}: {
  label: string;
  disabled?: boolean;
  value: readonly string[];
  options: readonly { value: T; label: string }[];
  commit: (value: T[]) => Promise<Result>;
}): JSX.Element {
  const [selected, setSelected] = useState(
    options.filter((o) => initial.includes(o.value)).map((o) => o.value),
  );
  const autosave = useAutosave(commit);
  return (
    <PropRow label={label}>
      <div className="flex flex-wrap gap-1.5 px-1 py-1.5" role="group" aria-label={label}>
        {options.map((o) => {
          const on = selected.includes(o.value);
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={on}
              disabled={disabled}
              onClick={() => {
                const next = on ? selected.filter((v) => v !== o.value) : [...selected, o.value];
                setSelected(next);
                autosave.now(next);
              }}
              className={`press rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset transition-colors ${
                on
                  ? 'bg-neutral-900 text-white ring-neutral-900'
                  : 'bg-white text-neutral-600 ring-neutral-200 hover:bg-neutral-50'
              }`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </PropRow>
  );
}
