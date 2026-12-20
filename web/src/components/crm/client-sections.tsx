'use client';

import { Fragment, type JSX } from 'react';
import type { ClientDetail } from '@/lib/crm/client-types';
import { fieldDef } from '@/lib/crm/portfolio-fields';
import type { PersonView } from '@/lib/crm/portfolio-types';
import { profileFieldShown } from '@/lib/crm/profile-questions';
import { AgeField } from './age-field';
import { ClientDetails } from './client-details';
import { ClientNotes } from './client-notes';
import { ContactGender } from './contact-gender';
import type { RowTarget } from './contact-editing';
import { FIELD_GRID, FormSection } from './controls/form-section';
import {
  BriefcaseIcon,
  HeartPulseIcon,
  IdCardIcon,
  LandmarkIcon,
  NoteIcon,
  PhoneIcon,
  ReceiptIcon,
} from './icons';
import { FieldRow } from './portfolio/edit-field';

interface Suggestions {
  readonly business: readonly string[];
  readonly occupation: readonly string[];
}

interface Props {
  readonly detail: ClientDetail;
  readonly person: PersonView;
  readonly suggestions: Suggestions;
  readonly viewAs?: string | undefined;
}

// Sections and fields follow how often they are filled (contacts: rfc, birth date, person type ~87%,
// phone and email ~80%, everything else empty), so what is usually there comes first.
const CONTACT = ['phone', 'email', 'phone_type'] as const;
const WORK = ['business', 'occupation', 'marital_status', 'income_range'] as const;
const HEALTH = [
  'conditions',
  'conditions_status',
  'medical_service',
  'medical_service_other',
  'retirement',
  'retirement_other',
] as const;
// Right after the name, in the same section (owner, 2026-12-19). Gender and Age share the same
// column beside Apellido materno so the compact gender buttons do not leave dead space (2026-12-20).
const IDENTITY = [
  'gender',
  'rfc',
  'birth_date',
  'person_type',
  'curp',
  'nationality',
  'birth_country',
] as const;
const COMPANY = ['business_name', 'incorporation_date', 'mercantile_folio'] as const;
const TAX = ['fiscal_name', 'fiscal_regime', 'fiscal_address_same'] as const;
const PUBLIC_OFFICE = ['pep', 'pep_agency', 'pep_role'] as const;

function GenderAgeField(props: {
  label: string;
  person: PersonView;
  target: RowTarget;
  viewAs?: string | undefined;
}): JSX.Element | null {
  const age = <AgeField person={props.person} target={props.target} />;
  if (props.person.person_type === 'moral') return age;
  return (
    <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3">
      <div className="grid content-start gap-0.5">
        <span className="px-2 text-xs font-medium text-neutral-600">{props.label}</span>
        <div>
          <ContactGender person={props.person} viewAs={props.viewAs} />
        </div>
      </div>
      {age}
    </div>
  );
}

function Fields(props: {
  names: readonly string[];
  person: PersonView;
  target: RowTarget;
  suggestions?: Suggestions | undefined;
  viewAs?: string | undefined;
  /** Inside a grid the caller already draws (the name's, in Datos personales). */
  inline?: boolean;
}): JSX.Element {
  const row: Record<string, unknown> = props.person;
  const Grid = props.inline === true ? Fragment : 'div';
  return (
    <Grid {...(props.inline === true ? {} : { className: FIELD_GRID })}>
      {props.names.map((name) => {
        const def = fieldDef('contact', name);
        if (def === undefined || !profileFieldShown(name, row)) return null;
        if (name === 'age')
          return <AgeField key={name} person={props.person} target={props.target} />;
        if (name === 'gender')
          return (
            <GenderAgeField
              key={name}
              label={def.label}
              person={props.person}
              target={props.target}
              viewAs={props.viewAs}
            />
          );
        const list =
          name === 'business'
            ? props.suggestions?.business
            : name === 'occupation'
              ? props.suggestions?.occupation
              : undefined;
        return (
          <FieldRow
            key={name}
            def={def}
            value={row[name]}
            target={props.target}
            stacked
            {...(list === undefined ? {} : { suggestions: list })}
          />
        );
      })}
    </Grid>
  );
}

export function ClientSections(props: Props): JSX.Element {
  const { person } = props;
  const target: RowTarget = { entity: 'contact', id: person.id, updatedAt: person.updated_at };
  const common = { person, target, viewAs: props.viewAs };
  const moral = person.person_type === 'moral';
  return (
    <div className="-mt-4">
      <FormSection title="Notas" Icon={NoteIcon}>
        <ClientNotes person={person} target={target} />
      </FormSection>
      <FormSection title="Datos personales" Icon={IdCardIcon}>
        <ClientDetails detail={props.detail}>
          <Fields inline names={moral ? [...IDENTITY, ...COMPANY] : IDENTITY} {...common} />
        </ClientDetails>
      </FormSection>
      <FormSection title="Contacto" Icon={PhoneIcon}>
        <Fields names={CONTACT} {...common} />
      </FormSection>
      <FormSection title="Perfil" Icon={BriefcaseIcon}>
        <Fields names={WORK} suggestions={props.suggestions} {...common} />
      </FormSection>
      <FormSection title="Salud y retiro" Icon={HeartPulseIcon}>
        <Fields names={HEALTH} {...common} />
      </FormSection>
      <FormSection title="Datos fiscales" Icon={ReceiptIcon}>
        <Fields names={TAX} {...common} />
      </FormSection>
      <FormSection title="Cargo público" Icon={LandmarkIcon}>
        <Fields names={PUBLIC_OFFICE} {...common} />
      </FormSection>
    </div>
  );
}
