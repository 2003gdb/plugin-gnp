'use client';

// Perfil split into tabs. "Cliente" holds notes, name, contracted lines, the profile questions and the
// persona data in one flow; Domicilio, Autos and Familia (last) each get their own tab.
import type { JSX } from 'react';
import type { ClientDetail } from '@/lib/crm/clients-data';
import { FIELDS } from '@/lib/crm/portfolio-fields';
import type { Portfolio } from '@/lib/crm/portfolio-types';
import { profileFieldShown } from '@/lib/crm/profile-questions';
import { AgeField } from './age-field';
import { ClientDetails } from './client-details';
import { Family } from './client-family';
import { ClientNotes } from './client-notes';
import type { RowTarget } from './contact-editing';
import { FIELD_GRID } from './controls/form-section';
import { SectionTabs, type SectionTab } from './controls/section-tabs';
import { CarIcon, GroupIcon, PinIcon, PolicyIcon, UserIcon } from './icons';
import { ClientDocumentsPanel } from './portfolio/client-documents';
import { FieldRow } from './portfolio/edit-field';
import { AddressFields, VehiclesPanel } from './portfolio/profile-portfolio-sections';
import { PortfolioFields } from './portfolio/section';

const PROFILE = FIELDS.filter((f) => f.section === 'Perfil' && f.field !== 'notes');
const NAME_FIELDS = ['first_names', 'last_name_1', 'last_name_2'] as const;

type TabId = 'cliente' | 'domicilio' | 'autos' | 'documentos' | 'familia';

const TABS: readonly SectionTab<TabId>[] = [
  { id: 'cliente', label: 'Cliente', Icon: UserIcon },
  { id: 'domicilio', label: 'Domicilio', Icon: PinIcon },
  { id: 'autos', label: 'Autos', Icon: CarIcon },
  { id: 'documentos', label: 'Documentos', Icon: PolicyIcon },
  { id: 'familia', label: 'Familia', Icon: GroupIcon },
];

export interface ProfileSuggestions {
  readonly business: readonly string[];
  readonly occupation: readonly string[];
}

interface Props {
  detail: ClientDetail;
  portfolio: Portfolio;
  suggestions: ProfileSuggestions;
  agentId?: string | undefined;
  onReload: () => void;
}

function ClientTab(props: Props): JSX.Element {
  const { person } = props.portfolio;
  const row: Record<string, unknown> = person;
  const target: RowTarget = { entity: 'contact', id: person.id, updatedAt: person.updated_at };
  return (
    <div className="space-y-2.5">
      <ClientNotes person={person} target={target} />
      <ClientDetails detail={props.detail} />
      <div className={FIELD_GRID}>
        {PROFILE.filter((def) => profileFieldShown(def.field, row)).map((def) =>
          def.field === 'age' ? (
            <AgeField key={def.field} person={person} target={target} />
          ) : (
            <FieldRow
              key={def.field}
              def={def}
              value={row[def.field]}
              target={target}
              stacked
              suggestions={
                def.field === 'business'
                  ? props.suggestions.business
                  : def.field === 'occupation'
                    ? props.suggestions.occupation
                    : []
              }
            />
          ),
        )}
      </div>
      <PortfolioFields
        entity="contact"
        sections={[
          'Persona',
          'Datos fiscales',
          ...(person.person_type === 'moral' ? ['Persona moral'] : []),
        ]}
        exclude={NAME_FIELDS}
        row={person}
        showAll
      />
    </div>
  );
}

export function ProfileTabs(props: Props): JSX.Element {
  const common = { agentId: props.agentId, onDone: props.onReload };
  return (
    <SectionTabs label="Perfil del cliente" tabs={TABS}>
      {(tab) =>
        tab === 'cliente' ? (
          <ClientTab {...props} />
        ) : tab === 'domicilio' ? (
          <AddressFields person={props.portfolio.person} />
        ) : tab === 'autos' ? (
          <VehiclesPanel portfolio={props.portfolio} {...common} />
        ) : tab === 'documentos' ? (
          <ClientDocumentsPanel portfolio={props.portfolio} {...common} />
        ) : (
          <Family portfolio={props.portfolio} viewAs={props.agentId} onDone={props.onReload} />
        )
      }
    </SectionTabs>
  );
}
