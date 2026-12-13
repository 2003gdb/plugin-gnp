'use client';

// Perfil → Familia: the people of the client's group, so César sees at a glance who has no policy with
// him yet. Each relative opens to a few fields, most of them one click. "+ Otro" adds anyone else.
import type { JSX } from 'react';
import { fieldDef, RELATIONSHIPS } from '@/lib/crm/portfolio-fields';
import type { FamilyMember, Portfolio } from '@/lib/crm/portfolio-types';
import { useContactEditing, type RowTarget } from './contact-editing';
import { AddRelative, FamilySuggestions } from './family-add';
import { FIELD_GRID } from './controls/form-section';
import { UserIcon } from './icons';
import { FieldRow } from './portfolio/edit-field';
import { PortfolioSection } from './portfolio/section';
import { ChoiceProp } from './props';

const GENDERS = [
  ['femenino', '♀ Mujer'],
  ['masculino', '♂ Hombre'],
] as const;
const YES_NO = [
  ['true', 'Sí'],
  ['false', 'No'],
] as const;

type Options = readonly (readonly [string, string])[];
const label = (options: Options, value: string | null) =>
  options.find(([v]) => v === value)?.[1] ?? null;
const yesNo = (v: boolean | null): string => (v === null ? '' : String(v));

function PolicyBadge({ policy }: { policy: string | null }): JSX.Element {
  return policy === null ? (
    <span className="shrink-0 text-xs text-amber-700">sin póliza</span>
  ) : (
    <span className="shrink-0 text-xs text-emerald-700">{policy} vigente</span>
  );
}

function summary(m: FamilyMember): string {
  return [
    label(RELATIONSHIPS, m.relationship),
    m.age === null ? null : `${String(m.age)} años`,
    m.gender === 'femenino' ? '♀' : m.gender === 'masculino' ? '♂' : null,
    m.drives === true ? 'maneja' : null,
    m.phone,
  ]
    .filter((x) => x !== null && x !== '')
    .join(' · ');
}

function Text(props: {
  field: string;
  member: FamilyMember;
  target: RowTarget;
}): JSX.Element | null {
  const def = fieldDef('contact', props.field);
  if (def === undefined) return null;
  const row: Record<string, unknown> = props.member;
  return <FieldRow def={def} value={row[props.field]} target={props.target} stacked />;
}

function Relative({ member }: { member: FamilyMember }): JSX.Element {
  const editing = useContactEditing();
  const target: RowTarget = { entity: 'contact', id: member.id, updatedAt: member.updated_at };
  const choice = (c: { field: string; title: string; options: Options; value: string }) => (
    <ChoiceProp
      label={c.title}
      value={c.value}
      options={c.options}
      stacked
      disabled={editing.blocked}
      commit={(next) => editing.saveRow(target, c.field, next)}
    />
  );
  const ask = (field: 'drives' | 'other_insurance' | 'economic_dependent', title: string) =>
    choice({ field, title, options: YES_NO, value: yesNo(member[field]) });
  return (
    <PortfolioSection
      icon={<UserIcon />}
      title={member.name === '' ? 'Sin nombre' : member.name}
      meta={summary(member)}
      badge={<PolicyBadge policy={member.policy} />}
    >
      <div className={FIELD_GRID}>
        <Text field="name" member={member} target={target} />
        {choice({
          field: 'relationship',
          title: 'Parentesco',
          options: RELATIONSHIPS,
          value: member.relationship ?? '',
        })}
        <Text field="age" member={member} target={target} />
        <Text field="phone" member={member} target={target} />
        {choice({ field: 'gender', title: 'Género', options: GENDERS, value: member.gender ?? '' })}
        {ask('drives', '¿Maneja?')}
        {ask('other_insurance', '¿Seguro con otra?')}
        {member.other_insurance === true ? (
          <Text field="other_insurer" member={member} target={target} />
        ) : null}
        {ask('economic_dependent', '¿Depende económicamente?')}
        {choice({
          field: 'direct_contact',
          title: 'César la contacta',
          options: YES_NO,
          value: String(member.direct_contact),
        })}
      </div>
    </PortfolioSection>
  );
}

export function Family(props: {
  portfolio: Portfolio;
  viewAs?: string | undefined;
  onDone: () => void;
}): JSX.Element {
  const { person, group } = props.portfolio;
  const common = { personId: person.id, viewAs: props.viewAs, onDone: props.onDone };
  return (
    <div className="space-y-2">
      <FamilySuggestions {...common} />
      {group.main === null ? null : (
        <div className="flex items-center gap-2 px-3 py-2 text-sm">
          <span className="min-w-0 flex-1 truncate">
            <span className="font-medium">★ {group.main.name}</span>
            <span className="ml-2 text-neutral-500">principal</span>
          </span>
          <PolicyBadge policy={group.main.policy} />
        </div>
      )}
      {group.members.map((m) => (
        <Relative key={m.id} member={m} />
      ))}
      <AddRelative {...common} />
    </div>
  );
}
