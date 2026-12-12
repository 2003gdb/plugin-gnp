'use client';
// "Perfil", the first tab of the client card: name, interests, notes, business, job, the owner's profile
// questions (age, income, conditions, medical service, retirement) and family.
import { useEffect, useState } from 'react';
import type { JSX } from 'react';
import { profileSuggestionsAction } from '@/app/(app)/clientes/profile-actions';
import type { ClientDetail } from '@/lib/crm/clients-data';
import { FIELDS } from '@/lib/crm/portfolio-fields';
import { profileFieldShown } from '@/lib/crm/profile-questions';
import type { PersonView } from '@/lib/crm/portfolio-types';
import { ClientDetails } from './client-details';
import { Family } from './client-family';
import { useContactEditing, type RowTarget } from './contact-editing';
import { FieldRow } from './portfolio/edit-field';
import { ProfilePortfolioSections } from './portfolio/profile-portfolio-sections';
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

/** The businesses and jobs César already wrote, offered while typing. */
function useProfileSuggestions(viewAs: string | undefined) {
  const [lists, setLists] = useState<{ business: string[]; occupation: string[] }>({
    business: [],
    occupation: [],
  });
  useEffect(() => {
    let live = true;
    void profileSuggestionsAction(viewAs === undefined ? {} : { agentId: viewAs }).then((found) => {
      if (live) setLists(found);
    });
    return () => {
      live = false;
    };
  }, [viewAs]);
  return lists;
}

export function ClientProfile(props: {
  detail: ClientDetail;
  viewAs?: string | undefined;
  onReload: () => void;
}): JSX.Element {
  const { detail } = props;
  const suggestions = useProfileSuggestions(props.viewAs);
  const portfolio = detail.portfolio;
  if (portfolio === null) return <ClientDetails detail={detail} />;
  const person = portfolio.person;
  const row: Record<string, unknown> = person;
  const target: RowTarget = { entity: 'contact', id: person.id, updatedAt: person.updated_at };
  return (
    <div className="space-y-6">
      <ClientDetails detail={detail} />
      <Notes person={person} target={target} />
      <section className="space-y-0.5">
        {PROFILE.filter((def) => profileFieldShown(def.field, row)).map((def) => (
          <FieldRow
            key={def.field}
            def={def}
            value={row[def.field]}
            target={target}
            suggestions={
              def.field === 'business'
                ? suggestions.business
                : def.field === 'occupation'
                  ? suggestions.occupation
                  : []
            }
          />
        ))}
      </section>
      <Family portfolio={portfolio} viewAs={props.viewAs} onDone={props.onReload} />
      <ProfilePortfolioSections
        portfolio={portfolio}
        agentId={props.viewAs}
        onDone={props.onReload}
      />
    </div>
  );
}
