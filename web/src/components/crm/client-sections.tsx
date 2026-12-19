'use client';

// The Cliente tab of Perfil, grouped by what the agent is doing: who they are to César, how to reach
// them, what they do, health and retirement, identity, tax data and public office. Identity gaps
// the CURP or RFC can fill are offered in one click; a missing birth date is saved by itself when
// the RFC checks out (check digit and name letters).
import { useEffect, useRef, useState, type JSX } from 'react';
import type { ClientDetail } from '@/lib/crm/client-types';
import { mexicoToday } from '@/lib/crm/carrier-status';
import {
  birthDateFromRfc,
  identityHints,
  rfcCheckDigitOk,
  rfcMatchesName,
  type IdentityHints,
} from '@/lib/crm/identity-hints';
import { fieldDef } from '@/lib/crm/portfolio-fields';
import type { PersonView } from '@/lib/crm/portfolio-types';
import { profileFieldShown } from '@/lib/crm/profile-questions';
import { AgeField } from './age-field';
import { ClientDetails } from './client-details';
import { ClientNotes } from './client-notes';
import { ContactGender } from './contact-gender';
import { useContactEditing, type RowTarget } from './contact-editing';
import { Button } from './controls/button';
import { FIELD_GRID, FormSection } from './controls/form-section';
import {
  BriefcaseIcon,
  HeartPulseIcon,
  IdCardIcon,
  LandmarkIcon,
  NoteIcon,
  PhoneIcon,
  ReceiptIcon,
  UserIcon,
} from './icons';
import { FieldRow } from './portfolio/edit-field';
import { formatShortDateMx } from './portfolio/policy-receipts';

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
const WORK = ['business', 'occupation', 'age', 'marital_status', 'income_range'] as const;
const HEALTH = [
  'conditions',
  'conditions_status',
  'medical_service',
  'medical_service_other',
  'retirement',
  'retirement_other',
] as const;
const IDENTITY = [
  'rfc',
  // Gender sits top right, beside the RFC (owner, 2026-12-19).
  'gender',
  'birth_date',
  'person_type',
  'curp',
  'nationality',
  'birth_country',
] as const;
const COMPANY = ['business_name', 'incorporation_date', 'mercantile_folio'] as const;
const TAX = ['fiscal_name', 'fiscal_regime', 'fiscal_address_same'] as const;
const PUBLIC_OFFICE = ['pep', 'pep_agency', 'pep_role'] as const;

const PERSON_TYPE = { fisica: 'Persona física', moral: 'Persona moral' } as const;

/** The birth date to save without asking: empty today and read from an RFC we can trust. */
function rfcBirthDate(person: PersonView, today: string): string | undefined {
  if ((person.birth_date ?? '') !== '') return undefined;
  const rfc = person.rfc ?? '';
  if (!rfcCheckDigitOk(rfc) || !rfcMatchesName(rfc, person)) return undefined;
  return birthDateFromRfc(rfc, today) ?? undefined;
}

/** The empty identity fields the CURP / RFC can fill, as [field, value to save, text to show]. */
export function pendingIdentityHints(
  person: PersonView,
  hints: IdentityHints,
): [string, string, string][] {
  const row: Record<string, unknown> = person;
  const empty = (field: string): boolean =>
    row[field] === null || row[field] === undefined || row[field] === '';
  const out: [string, string, string][] = [];
  const add = (field: keyof IdentityHints, show: (v: string) => string): void => {
    const value = hints[field];
    if (value !== undefined && empty(field)) out.push([field, value, show(value)]);
  };
  add('birth_date', (v) => `nacimiento ${formatShortDateMx(v) ?? v}`);
  add('person_type', (v) => (v === 'moral' ? PERSON_TYPE.moral : PERSON_TYPE.fisica));
  add('incorporation_date', (v) => `constitución ${formatShortDateMx(v) ?? v}`);
  add('nationality', (v) => v.toLowerCase());
  add('birth_country', (v) => `nació en ${v}`);
  add('fiscal_name', (v) => `nombre fiscal ${v}`);
  return out;
}

function HintsBar(props: {
  person: PersonView;
  target: RowTarget;
  onSaved: () => void;
}): JSX.Element | null {
  const editing = useContactEditing();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const today = mexicoToday();
  const auto = rfcBirthDate(props.person, today);
  const items = pendingIdentityHints(props.person, identityHints(props.person, today)).filter(
    ([field]) => auto === undefined || field !== 'birth_date',
  );
  const { person, target, onSaved } = props;
  const tried = useRef<string>(undefined);
  useEffect(() => {
    const key = `${person.id}:${person.rfc ?? ''}`;
    if (auto === undefined || editing.disabled || tried.current === key) return;
    tried.current = key;
    void editing.saveRow(target, 'birth_date', auto).then((res) => {
      if (res.ok) onSaved();
      else setError(res.error);
    });
  }, [auto, editing, person.id, person.rfc, target, onSaved]);
  if (items.length === 0 || editing.disabled) return null;
  const source = (props.person.curp ?? '') !== '' ? 'CURP' : 'RFC';
  const apply = async (): Promise<void> => {
    setSaving(true);
    setError(undefined);
    for (const [field, value] of items) {
      const res = await editing.saveRow(props.target, field, value);
      if (!res.ok) {
        setError(res.error);
        setSaving(false);
        return;
      }
    }
    setSaving(false);
    props.onSaved();
  };
  return (
    <div className="col-span-full flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg bg-neutral-50 px-3 py-2 text-[13px]">
      <span className="min-w-0 flex-1 text-neutral-600">
        <span className="font-medium text-neutral-800">Según el {source}: </span>
        {items.map(([, , text]) => text).join(' · ')}
      </span>
      <Button
        variant="secondary"
        size="sm"
        disabled={saving || editing.blocked}
        onClick={() => {
          void apply();
        }}
      >
        Completar
      </Button>
      {error === undefined ? null : <span className="w-full text-xs text-red-700">{error}</span>}
    </div>
  );
}

function Fields(props: {
  names: readonly string[];
  person: PersonView;
  target: RowTarget;
  suggestions?: Suggestions | undefined;
  /** Changes after a hint is accepted, so the fields show what was saved. */
  version: number;
  lead?: JSX.Element | null;
  viewAs?: string | undefined;
}): JSX.Element {
  const row: Record<string, unknown> = props.person;
  return (
    <div className={FIELD_GRID}>
      {props.lead}
      {props.names.map((name) => {
        const def = fieldDef('contact', name);
        if (def === undefined || !profileFieldShown(name, row)) return null;
        if (name === 'age')
          return <AgeField key={name} person={props.person} target={props.target} />;
        if (name === 'gender')
          return (
            <div key={name} className="grid min-w-0 content-start gap-0.5">
              <span className="px-2 text-xs font-medium text-neutral-600">{def.label}</span>
              <div>
                <ContactGender person={props.person} viewAs={props.viewAs} />
              </div>
            </div>
          );
        const list =
          name === 'business'
            ? props.suggestions?.business
            : name === 'occupation'
              ? props.suggestions?.occupation
              : undefined;
        return (
          <FieldRow
            key={`${name}:${String(props.version)}`}
            def={def}
            value={row[name]}
            target={props.target}
            stacked
            {...(list === undefined ? {} : { suggestions: list })}
          />
        );
      })}
    </div>
  );
}

export function ClientSections(props: Props): JSX.Element {
  const { person } = props;
  const target: RowTarget = { entity: 'contact', id: person.id, updatedAt: person.updated_at };
  const [version, setVersion] = useState(0);
  const common = { person, target, version, viewAs: props.viewAs };
  const moral = person.person_type === 'moral';
  return (
    <div className="-mt-4">
      <FormSection title="Notas" Icon={NoteIcon}>
        <ClientNotes person={person} target={target} />
      </FormSection>
      <FormSection title="Relación comercial" Icon={UserIcon}>
        <ClientDetails detail={props.detail} />
      </FormSection>
      <FormSection title="Datos personales" Icon={IdCardIcon}>
        <Fields
          names={moral ? [...IDENTITY, ...COMPANY] : IDENTITY}
          {...common}
          lead={
            <HintsBar
              person={person}
              target={target}
              onSaved={() => {
                setVersion((v) => v + 1);
              }}
            />
          }
        />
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
