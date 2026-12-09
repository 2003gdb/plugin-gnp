'use client';

// Property rows for the client panel: label on the left, an editable value on the right that looks
// like text until hovered or focused. Each one autosaves (see use-autosave.ts).
import { useId, useState } from 'react';
import type { JSX, ReactNode } from 'react';
import { useAutosave } from './use-autosave';

type Result = { ok: true } | { ok: false; error: string };

// The hover tint is off while another field has focus: after Tab the pointer still rests on the
// row just left, and it must not look like the active one.
const EDITABLE =
  'w-full rounded-md bg-transparent px-2 py-1.5 text-[14px] text-neutral-900 outline-none transition-colors placeholder:text-neutral-400 [body:not(:has(:is(input,textarea,select):focus))_&:hover]:bg-neutral-100/80 focus:bg-white focus:ring-1 focus:ring-neutral-300';

export function PropRow({ label, children }: { label: string; children: ReactNode }): JSX.Element {
  return (
    <div className="grid grid-cols-[112px_minmax(0,1fr)] items-start gap-2">
      <span className="pt-2 text-[13px] text-neutral-500">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function PropSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}): JSX.Element {
  return (
    <section className="space-y-0.5">
      <h3 className="label-caps px-0 pb-1.5 font-medium text-neutral-400">{title}</h3>
      {children}
    </section>
  );
}

interface TextPropProps {
  label: string;
  value: string;
  commit: (value: string) => Promise<Result>;
  placeholder?: string;
  multiline?: boolean;
  inputMode?: 'numeric' | undefined;
  maxLength?: number;
  disabled?: boolean;
  /** Values offered while typing (what César already wrote elsewhere). */
  suggestions?: readonly string[];
  /** How the value reads once the field is left (money as $1,000.00). */
  format?: (value: string) => string;
}

export function TextProp(props: TextPropProps): JSX.Element {
  const [value, setValue] = useState(props.value);
  const autosave = useAutosave(props.commit);
  const listId = useId();
  const common = {
    'aria-label': props.label,
    disabled: props.disabled,
    value,
    placeholder: props.placeholder ?? 'Vacío',
    maxLength: props.maxLength ?? 200,
    onBlur: () => {
      autosave.flush();
      if (props.format !== undefined) setValue(props.format(value));
    },
    className: EDITABLE,
  };
  return (
    <PropRow label={props.label}>
      {props.multiline === true ? (
        <textarea
          {...common}
          rows={1}
          className={`${EDITABLE} field-sizing-content min-h-9 resize-none`}
          onChange={(e) => {
            setValue(e.target.value);
            autosave.schedule(e.target.value);
          }}
        />
      ) : (
        <input
          {...common}
          inputMode={props.inputMode}
          autoComplete="off"
          list={props.suggestions === undefined ? undefined : listId}
          onChange={(e) => {
            setValue(e.target.value);
            autosave.schedule(e.target.value);
          }}
        />
      )}
      {props.suggestions === undefined ? null : (
        <datalist id={listId}>
          {props.suggestions.map((v) => (
            <option key={v} value={v} />
          ))}
        </datalist>
      )}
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
}): JSX.Element {
  const [value, setValue] = useState(props.value);
  const autosave = useAutosave(props.commit);
  return (
    <PropRow label={props.label}>
      <div className="flex flex-wrap gap-1.5 px-1 py-1.5" role="group" aria-label={props.label}>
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
    </PropRow>
  );
}

interface SelectPropProps<T extends string> {
  label: string;
  disabled?: boolean;
  value: T;
  options: readonly { value: T; label: string }[];
  commit: (value: T) => Promise<Result>;
}

export function SelectProp<T extends string>(props: SelectPropProps<T>): JSX.Element {
  const [value, setValue] = useState(props.value);
  const autosave = useAutosave(props.commit);
  return (
    <PropRow label={props.label}>
      <select
        aria-label={props.label}
        disabled={props.disabled}
        value={value}
        onChange={(e) => {
          const next = props.options.find((o) => o.value === e.target.value)?.value;
          if (next === undefined) return;
          setValue(next);
          autosave.now(next);
        }}
        className={`${EDITABLE} cursor-pointer appearance-none`}
      >
        {props.options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </PropRow>
  );
}

export function DateProp({
  label,
  value: initial,
  commit,
  disabled,
}: {
  label: string;
  disabled?: boolean;
  value: string | null;
  commit: (value: string) => Promise<Result>;
}): JSX.Element {
  const [value, setValue] = useState(initial ?? '');
  const autosave = useAutosave(commit);
  return (
    <PropRow label={label}>
      <input
        type="date"
        disabled={disabled}
        aria-label={label}
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          autosave.now(e.target.value);
        }}
        className={`${EDITABLE} ${value === '' ? 'text-neutral-400' : ''}`}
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
