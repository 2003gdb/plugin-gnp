'use client';
// "Perfil", the first tab of the client card: who the client is, to sell them more. Business, job,
// spouse, children, the commercial relation and free notes, all saved as they are typed.
import { useState } from 'react';
import type { JSX } from 'react';
import type { ClientDetail } from '@/lib/crm/clients-data';
import { FIELDS } from '@/lib/crm/portfolio-fields';
import type { PersonView } from '@/lib/crm/portfolio-types';
import { ClientDetails } from './client-details';
import { useContactEditing, type RowTarget } from './contact-editing';
import { FieldRow } from './portfolio/edit-field';
import { PropSection } from './props';
import { useAutosave } from './use-autosave';

const PROFILE = FIELDS.filter((f) => f.section === 'Perfil' && f.field !== 'notes');

function Notes({ person, target }: { person: PersonView; target: RowTarget }): JSX.Element {
  const editing = useContactEditing();
  const [value, setValue] = useState(person.notes ?? '');
  const autosave = useAutosave((raw: string) => editing.saveRow(target, 'notes', raw));
  return (
    <PropSection title="Notas">
      <textarea
        aria-label="Notas"
        value={value}
        maxLength={5000}
        disabled={editing.blocked}
        onChange={(e) => {
          setValue(e.target.value);
          autosave.schedule(e.target.value);
        }}
        onBlur={autosave.flush}
        className="field-sizing-content min-h-28 w-full resize-none rounded-lg border border-neutral-200 px-3 py-2 text-[14px] outline-none focus:border-neutral-400 focus:ring-4 focus:ring-neutral-900/5"
      />
    </PropSection>
  );
}

export function ClientProfile({ detail }: { detail: ClientDetail }): JSX.Element {
  const person = detail.portfolio?.person ?? null;
  if (person === null) return <ClientDetails detail={detail} />;
  const row: Record<string, unknown> = person;
  const target: RowTarget = { entity: 'contact', id: person.id, updatedAt: person.updated_at };
  return (
    <div className="space-y-6">
      <section className="space-y-0.5">
        {PROFILE.map((def) => (
          <FieldRow key={def.field} def={def} value={row[def.field]} target={target} />
        ))}
      </section>
      <ClientDetails detail={detail} />
      <Notes person={person} target={target} />
    </div>
  );
}
