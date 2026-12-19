'use client';
import type { JSX, ReactNode } from 'react';
import type { ClientDetail } from '@/lib/crm/client-types';
import { fieldDef } from '@/lib/crm/portfolio-fields';
import { useContactEditing } from './contact-editing';
import { LineTag } from './line-badge';
import { NameReview } from './name-review';
import { FieldRow } from './portfolio/edit-field';
import { FIELD_GRID } from './controls/form-section';
import { TextProp } from './props';

const NAME_FIELDS = ['first_names', 'last_name_1', 'last_name_2'] as const;

/** The client's name and contracted lines; `children` go in between, in the same grid. */
export function ClientDetails({
  detail,
  children,
}: {
  detail: ClientDetail;
  children?: ReactNode;
}): JSX.Element {
  const editing = useContactEditing();
  const person = detail.portfolio?.person;
  const needsReview =
    !editing.disabled &&
    person !== undefined &&
    person.person_type !== 'moral' &&
    NAME_FIELDS.every((field) => person[field] === null);
  const target =
    person === undefined
      ? undefined
      : { entity: 'contact' as const, id: person.id, updatedAt: person.updated_at };
  return (
    <div className={FIELD_GRID}>
        {person === undefined || person.person_type === 'moral' ? (
          <TextProp
            stacked
            label="Nombre"
            value={detail.name}
            maxLength={80}
            disabled={editing.disabled}
            commit={(value) => editing.save('name', value, { name: value.trim() })}
          />
        ) : needsReview ? (
          <div className="col-span-full">
            <NameReview key={detail.id} detail={detail} />
          </div>
        ) : (
          NAME_FIELDS.map((field) => {
            const def = fieldDef('contact', field);
            return def === undefined || target === undefined ? null : (
              <FieldRow key={field} def={def} value={person[field]} target={target} stacked />
            );
          })
        )}
        {children}
        <div className="col-span-full grid gap-1">
          <span className="px-2 text-xs font-medium text-neutral-600">Ramos contratados</span>
          {detail.lines.length === 0 ? (
            <p className="px-2 text-[13px] text-neutral-500">—</p>
          ) : (
            <div className="flex flex-wrap gap-1 px-2">
              {detail.lines.map((line) => (
                <LineTag key={line} line={line} />
              ))}
            </div>
          )}
        </div>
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
