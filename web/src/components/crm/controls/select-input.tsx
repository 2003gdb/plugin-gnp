'use client';

// The one select of the CRM: native list (best on phones) with our own chevron.
import type { JSX } from 'react';
import { CONTROL, SelectWithChevron } from './field';

export interface SelectOption<T extends string> {
  readonly value: T;
  readonly label: string;
  /** A prompt row ("Elige…") that can show but not be picked. */
  readonly disabled?: boolean | undefined;
}

/** Controlled with `value` + `onChange`, or left to a plain form with `name` + `defaultValue`. */
export function SelectInput<T extends string>(props: {
  label: string;
  value?: T | undefined;
  defaultValue?: T | undefined;
  options: readonly SelectOption<T>[];
  onChange?: ((value: T) => void) | undefined;
  name?: string | undefined;
  required?: boolean | undefined;
  disabled?: boolean | undefined;
  /** Marks a value picked but not yet saved. */
  dirty?: boolean | undefined;
}): JSX.Element {
  const { onChange } = props;
  return (
    <SelectWithChevron
      aria-label={props.label}
      data-policy-edit-dirty={props.dirty}
      name={props.name}
      required={props.required}
      disabled={props.disabled}
      value={props.value}
      defaultValue={props.defaultValue}
      onChange={
        onChange === undefined
          ? undefined
          : (event) => {
              const next = props.options.find(
                (option) => option.value === event.target.value,
              )?.value;
              if (next !== undefined) onChange(next);
            }
      }
      data-empty={props.value === ''}
      className={`${CONTROL} cursor-pointer data-[empty=true]:text-neutral-400`}
    >
      {props.options.map((option) => (
        <option key={option.value} value={option.value} disabled={option.disabled}>
          {option.label}
        </option>
      ))}
    </SelectWithChevron>
  );
}
