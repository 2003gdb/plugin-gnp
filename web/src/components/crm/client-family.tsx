'use client';

// Perfil → Familia: the people of the client's group, so César sees at a glance who has no policy with
// him yet. Each relative opens to a few fields, most of them one click. "+ Otro" adds anyone else.
import type { JSX } from 'react';
import { mexicoToday } from '@/lib/crm/carrier-status';
import { clientAge } from '@/lib/crm/client-age';
import { fieldDef, RELATIONSHIPS } from '@/lib/crm/portfolio-fields';
import type { FamilyMember, Portfolio } from '@/lib/crm/portfolio-types';
import { AgeField } from './age-field';
import { useContactEditing, type RowTarget } from './contact-editing';
import { ContactGender } from './contact-gender';
import { FamilyActions, type FamilyAction } from './family-actions';
import { AddRelative, FamilySuggestions } from './family-add';
import { FIELD_GRID } from './controls/form-section';
import { StarIcon, UserIcon } from './icons';
import { FieldRow } from './portfolio/edit-field';
import { PortfolioSection } from './portfolio/section';
import { ChoiceProp } from './props';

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
  const age = clientAge(m, mexicoToday());
  return [
    label(RELATIONSHIPS, m.relationship),
    age === null ? null : `${String(age)} años`,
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

const nameOf = (m: { name: string }): string => (m.name === '' ? 'Sin nombre' : m.name);

function Relative({
  member,
  main,
  actions,
  viewAs,
  onDone,
}: {
  member: FamilyMember;
  main: boolean;
  actions: readonly FamilyAction[];
  viewAs: string | undefined;
  onDone: () => void;
}): JSX.Element {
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
      icon={main ? <StarIcon /> : <UserIcon />}
      title={nameOf(member)}
      meta={[main ? 'principal' : '', summary(member)].filter((x) => x !== '').join(' · ')}
      badge={<PolicyBadge policy={member.policy} />}
    >
      <div className={FIELD_GRID}>
        <div className="col-span-full flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <Text field="name" member={member} target={target} />
          </div>
          <div className="mt-[18px] shrink-0">
            <ContactGender person={member} viewAs={viewAs} />
          </div>
        </div>
        {choice({
          field: 'relationship',
          title: 'Parentesco',
          options: RELATIONSHIPS,
          value: member.relationship ?? '',
        })}
        <AgeField person={member} target={target} />
        <Text field="phone" member={member} target={target} />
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
      <div className="mt-3 border-t border-neutral-100 pt-2">
        <FamilyActions policyFor={member.id} actions={actions} viewAs={viewAs} onDone={onDone} />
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
        <Relative
          member={group.main}
          main
          viewAs={props.viewAs}
          onDone={props.onDone}
          actions={[
            {
              kind: 'main',
              label: 'Cambiar principal',
              ask: `¿${nameOf(person)} pasa a ser principal en lugar de ${nameOf(group.main)}?`,
              op: 'make_main',
              contactId: person.id,
            },
            {
              kind: 'remove',
              label: 'Quitar',
              ask: `¿Quitar a ${nameOf(person)} de la familia de ${nameOf(group.main)}?`,
              op: 'remove',
              contactId: person.id,
            },
          ]}
        />
      )}
      {group.members.map((m) => (
        <Relative
          key={m.id}
          member={m}
          main={false}
          viewAs={props.viewAs}
          onDone={props.onDone}
          actions={[
            {
              kind: 'main',
              label: 'Hacer principal',
              ask: `¿${nameOf(m)} pasa a ser principal de la familia?`,
              op: 'make_main',
              contactId: m.id,
            },
            {
              kind: 'remove',
              label: 'Quitar',
              ask: `¿Quitar a ${nameOf(m)} de la familia?`,
              op: 'remove',
              contactId: m.id,
            },
          ]}
        />
      ))}
      <AddRelative {...common} />
    </div>
  );
}
