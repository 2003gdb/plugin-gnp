'use client';

// The one text input of the CRM. It is controlled: the form around it decides when to save.
import { useId, type JSX, type KeyboardEvent } from 'react';
import { CONTROL } from './field';

export interface TextInputProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: (() => void) | undefined;
  placeholder?: string | undefined;
  multiline?: boolean | undefined;
  inputMode?: 'numeric' | 'decimal' | 'tel' | undefined;
  type?: 'text' | 'tel' | undefined;
  /** A fixed sign shown before the value (the "$" of an amount); it can't be typed over. */
  prefix?: string | undefined;
  maxLength?: number | undefined;
  disabled?: boolean | undefined;
  required?: boolean | undefined;
  /** Values offered while typing (what César already wrote elsewhere). */
  suggestions?: readonly string[] | undefined;
  /** Marks a value typed but not yet saved. */
  dirty?: boolean | undefined;
  autoFocus?: boolean | undefined;
  onKeyDown?: ((event: KeyboardEvent<HTMLInputElement>) => void) | undefined;
  /** A long text (notes): taller from the start. */
  tall?: boolean | undefined;
}

export function TextInput(props: TextInputProps): JSX.Element {
  const listId = useId();
  const common = {
    'aria-label': props.label,
    'data-policy-edit-dirty': props.dirty,
    disabled: props.disabled,
    required: props.required,
    value: props.value,
    placeholder: props.placeholder ?? 'Vacío',
    maxLength: props.maxLength ?? 200,
    onBlur: props.onBlur,
  };
  if (props.multiline === true)
    return (
      <textarea
        {...common}
        rows={1}
        className={`${CONTROL} block field-sizing-content ${props.tall === true ? 'min-h-28' : 'min-h-9'} resize-none`}
        onChange={(event) => {
          props.onChange(event.target.value);
        }}
      />
    );
  const { prefix } = props;
  return (
    <div className="relative">
      {prefix === undefined ? null : (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-2 z-10 flex items-center text-sm text-neutral-600"
        >
          {prefix}
        </span>
      )}
      <input
        type={props.type ?? 'text'}
        {...common}
        className={prefix === undefined ? CONTROL : `${CONTROL} pl-6 tabular-nums`}
        inputMode={props.inputMode}
        autoComplete="off"
        autoFocus={props.autoFocus}
        onKeyDown={props.onKeyDown}
        list={props.suggestions === undefined ? undefined : listId}
        onChange={(event) => {
          const typed = event.target.value;
          props.onChange(prefix === undefined ? typed : typed.replaceAll(prefix, ''));
        }}
      />
      {props.suggestions === undefined ? null : (
        <datalist id={listId}>
          {props.suggestions.map((suggestion) => (
            <option key={suggestion} value={suggestion} />
          ))}
        </datalist>
      )}
    </div>
  );
}
