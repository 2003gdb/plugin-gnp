'use client';
import type { JSX } from 'react';
import type { ClientDetail } from '@/lib/crm/clients-data';
import { fieldDef } from '@/lib/crm/portfolio-fields';
import { LINES } from '@/types';
import { useContactEditing } from './contact-editing';
import { NameReview } from './name-review';
import { FieldRow } from './portfolio/edit-field';
import { PropRow, PropSection, TextProp } from './props';

const NAME_FIELDS = ['first_names', 'last_name_1', 'last_name_2'] as const;

export function ClientDetails({ detail }: { detail: ClientDetail }): JSX.Element {
  const editing = useContactEditing();
  const person = detail.portfolio?.person;
  const needsReview =
    !editing.disabled &&
    person !== undefined &&
    person.person_type !== 'moral' &&
    NAME_FIELDS.every((field) => person[field] === null);
  return (
    <div className="space-y-6">
      <PropSection title="Relación comercial">
        {person === undefined || person.person_type === 'moral' ? (
          <TextProp
            label="Nombre"
            value={detail.name}
            maxLength={80}
            disabled={editing.disabled}
            commit={(value) => editing.save('name', value, { name: value.trim() })}
          />
        ) : needsReview ? (
          <NameReview key={detail.id} detail={detail} />
        ) : (
          NAME_FIELDS.map((field) => {
            const def = fieldDef('contact', field);
            return def === undefined ? null : (
              <FieldRow
                key={field}
                def={def}
                value={person[field]}
                target={{ entity: 'contact', id: person.id, updatedAt: person.updated_at }}
              />
            );
          })
        )}
        <PropRow label="Ramos contratados">
          <p className="px-1 py-2 text-[13px] text-neutral-700">
            {detail.lines.length === 0
              ? '—'
              : detail.lines
                  .map((line) => LINES.find(({ value }) => value === line)?.label ?? line)
                  .join(', ')}
          </p>
        </PropRow>
      </PropSection>
    </div>
  );
}

export function DetailsSkeleton(): JSX.Element {
  return (
    <div aria-busy="true" aria-label="Cargando contacto" className="space-y-3">
      {[0, 1, 2, 3].map((n) => (
        <div key={n} className="h-4 animate-pulse rounded bg-neutral-100" />
      ))}
    </div>
  );
}
