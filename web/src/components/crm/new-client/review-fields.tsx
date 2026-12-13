'use client';

// The review's building blocks: the shared field controls bound to the draft, with their "Revisa"
// mark and the other readings of a value, and the phone.
import type { JSX, ReactNode } from 'react';
import { fieldDef, isMoney, type Entity } from '@/lib/crm/portfolio-fields';
import { FIELD_GRID } from '../controls/form-section';
import { FieldControl, settledText } from '../controls/field-control';
import { PropRow } from '../controls/field';
import { TextInput } from '../controls/text-input';
import { WarningIcon } from '../icons';
import { fieldKey, type DraftState, type Target } from './draft';

export type OnEdit = (target: Target, field: string, value: string) => void;

function ReviewMark(): JSX.Element {
  return (
    <span className="inline-flex items-center gap-1 font-normal text-amber-700 [&>svg]:size-3.5">
      <WarningIcon />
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
  /** A control that goes first in the same grid (the phone before the email). */
  lead?: ReactNode;
}): JSX.Element {
  return (
    <div className={FIELD_GRID}>
      {props.lead}
      {props.fields.map((field) => {
        const def = fieldDef(props.entity, field);
        if (def === undefined) return null;
        const key = fieldKey(props.target, field);
        const choices = props.state.alternatives[key];
        const read = props.values[field] ?? props.state.saved[key] ?? '';
        // A read amount may carry its "$": the sign is drawn outside the box.
        const value = isMoney(def) ? read.replaceAll('$', '') : read;
        const choose = (next: string): void => {
          props.onEdit(props.target, field, next);
        };
        return (
          <div key={field} className="min-w-0 space-y-1.5">
            <FieldControl
              def={def}
              value={value}
              stacked
              mark={props.state.review.has(key) ? <ReviewMark /> : undefined}
              onChange={choose}
              onBlur={() => {
                const settled = settledText(def, value);
                if (settled !== value) choose(settled);
              }}
            />
            {choices === undefined ? null : (
              <div role="group" aria-label={`Opciones para ${def.label}`} className="space-y-1">
                {choices.map((choice) => (
                  <button
                    key={choice.source}
                    type="button"
                    aria-pressed={choice.value === read}
                    className="block w-full rounded-md px-2 py-1 text-left text-xs break-words text-neutral-600 hover:bg-neutral-100 aria-pressed:bg-neutral-100 aria-pressed:text-neutral-900"
                    onClick={() => {
                      choose(choice.value);
                    }}
                  >
                    <span className="font-medium">{choice.source}</span> · {choice.value}
                  </button>
                ))}
              </div>
            )}
          </div>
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
  stored?: string | null | undefined;
  onChange: (part: 'countryCode' | 'number', value: string) => void;
}): JSX.Element {
  if (props.stored != null && props.stored.trim() !== '') {
    return (
      <PropRow label="Teléfono" stacked>
        <span className="text-sm">{props.stored}</span>
      </PropRow>
    );
  }
  return (
    <PropRow
      label="Teléfono"
      stacked
      mark={props.required ? <span className="text-red-700">*</span> : undefined}
    >
      <div className="flex divide-x divide-neutral-200">
        <div className="w-20 shrink-0">
          <TextInput
            label="Lada del país"
            prefix="+"
            inputMode="numeric"
            maxLength={4}
            placeholder="52"
            value={props.countryCode}
            onChange={(value) => {
              props.onChange('countryCode', value);
            }}
          />
        </div>
        <div className="min-w-0 flex-1">
          <TextInput
            label="Número"
            type="tel"
            inputMode="tel"
            maxLength={20}
            required={props.required}
            placeholder={props.stored ?? '10 dígitos'}
            value={props.number}
            onChange={(value) => {
              props.onChange('number', value);
            }}
          />
        </div>
      </div>
    </PropRow>
  );
}
