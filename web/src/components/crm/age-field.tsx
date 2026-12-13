'use client';

// "Edad": worked out from the birth date when there is one (read only), else typed by hand.
import type { JSX } from 'react';
import { mexicoToday } from '@/lib/crm/carrier-status';
import { clientAge } from '@/lib/crm/client-age';
import { fieldDef } from '@/lib/crm/portfolio-fields';
import type { RowTarget } from './contact-editing';
import { PropRow } from './controls/field';
import { FieldRow } from './portfolio/edit-field';

export function AgeField({
  person,
  target,
}: {
  person: { readonly birth_date?: string | null; readonly age: number | null };
  target: RowTarget;
}): JSX.Element | null {
  const birth = person.birth_date ?? null;
  if (birth === null) {
    const def = fieldDef('contact', 'age');
    return def === undefined ? null : (
      <FieldRow def={def} value={person.age} target={target} stacked />
    );
  }
  const age = clientAge({ birth_date: birth }, mexicoToday());
  return (
    <PropRow
      stacked
      label="Edad"
      mark={<span className="font-normal text-neutral-400">por fecha de nacimiento</span>}
    >
      <p className="rounded-md bg-neutral-50 px-2 py-1.5 text-[14px] text-neutral-700">
        {age === null ? '—' : `${String(age)} años`}
      </p>
    </PropRow>
  );
}
