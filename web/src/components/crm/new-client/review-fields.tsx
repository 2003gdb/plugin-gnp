'use client';

// The review's building blocks: one editable field with its "Revisa" mark, and the phone.
import type { JSX } from 'react';
import { fieldDef, type Entity } from '@/lib/crm/portfolio-fields';
import { FieldInput } from '../portfolio/edit-field';
import { fieldKey, type DraftState, type Target } from './draft';

export type OnEdit = (target: Target, field: string, value: string) => void;

const LABEL = 'block space-y-1 text-xs text-neutral-500';

function ReviewMark(): JSX.Element {
  return (
    <span className="inline-flex items-center gap-1 text-amber-700">
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-amber-500" />
      Revisa
    </span>
  );
}

export function DraftFields(props: {
  entity: Entity;
  fields: readonly string[];
  target: Target;
  values: Readonly<Record<string, string>>;
  state: DraftState;
  onEdit: OnEdit;
}): JSX.Element {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {props.fields.map((field) => {
        const def = fieldDef(props.entity, field);
        if (def === undefined) return null;
        const doubt = props.state.review.has(fieldKey(props.target, field));
        return (
          <label key={field} className={LABEL}>
            <span className="flex items-center gap-2">
              {def.label}
              {doubt ? <ReviewMark /> : null}
            </span>
            <FieldInput
              def={def}
              value={props.values[field] ?? ''}
              onChange={(value) => {
                props.onEdit(props.target, field, value);
              }}
            />
          </label>
        );
      })}
    </div>
  );
}

/** Country code (+52 by default, editable) and number. Required for a new client. */
export function PhoneField(props: {
  countryCode: string;
  number: string;
  required: boolean;
  onChange: (part: 'countryCode' | 'number', value: string) => void;
}): JSX.Element {
  const input = 'rounded-md border border-neutral-300 px-3 py-2 text-sm';
  return (
    <fieldset className={LABEL}>
      <legend className="pb-1">
        Teléfono{props.required ? <span className="text-red-700"> *</span> : null}
      </legend>
      <div className="flex gap-2">
        <label className="flex items-center gap-1">
          <span aria-hidden="true" className="text-sm text-neutral-500">
            +
          </span>
          <input
            aria-label="Lada del país"
            className={`${input} w-16`}
            inputMode="numeric"
            maxLength={4}
            value={props.countryCode}
            onChange={(event) => {
              props.onChange('countryCode', event.target.value);
            }}
          />
        </label>
        <input
          aria-label="Número"
          className={`${input} min-w-0 flex-1`}
          type="tel"
          autoComplete="off"
          inputMode="tel"
          maxLength={20}
          required={props.required}
          placeholder="10 dígitos"
          value={props.number}
          onChange={(event) => {
            props.onChange('number', event.target.value);
          }}
        />
      </div>
    </fieldset>
  );
}
