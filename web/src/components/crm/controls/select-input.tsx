'use client';

// The one select of the CRM: native list (best on phones) with our own chevron.
import type { JSX } from 'react';
import { CONTROL, SelectWithChevron } from './field';

export interface SelectOption<T extends string> {
  readonly value: T;
  readonly label: string;
}

export function SelectInput<T extends string>(props: {
  label: string;
  value: T;
  options: readonly SelectOption<T>[];
  onChange: (value: T) => void;
  disabled?: boolean | undefined;
  /** Marks a value picked but not yet saved. */
  dirty?: boolean | undefined;
}): JSX.Element {
  return (
    <SelectWithChevron
      aria-label={props.label}
      data-policy-edit-dirty={props.dirty}
      disabled={props.disabled}
      value={props.value}
      onChange={(event) => {
        const next = props.options.find((option) => option.value === event.target.value)?.value;
        if (next !== undefined) props.onChange(next);
      }}
      data-empty={props.value === ''}
      className={`${CONTROL} cursor-pointer data-[empty=true]:text-neutral-400`}
    >
      {props.options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </SelectWithChevron>
  );
}
