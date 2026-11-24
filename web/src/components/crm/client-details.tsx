'use client';

// «Datos» tab of the client panel: client, policy and what the assistant noted, all autosaved.
import type { JSX } from 'react';
import { updateContactData, updateContactField } from '@/app/actions/crm';
import type { ClientField } from '@/lib/crm/field';
import { CLIENT_TYPES, LINES, STAGES } from '@/types';
import type { Contact, ContactData } from '@/types';
import { DATA_FIELDS } from './format';
import { ChipsProp, DateProp, PropRow, PropSection, SelectProp, TextProp } from './props';

export type DetailContact = Pick<
  Contact,
  | 'id'
  | 'stage'
  | 'client_type'
  | 'lines'
  | 'next_contact_on'
  | 'policy_number'
  | 'policy_start_on'
  | 'coverage'
>;

export function ClientDetails({
  contact,
  data,
  lastContact,
}: {
  contact: DetailContact;
  data: ContactData;
  lastContact: string | null;
}): JSX.Element {
  const id = contact.id;
  const field =
    <V,>(name: ClientField) =>
    (value: V) =>
      updateContactField(id, { field: name, value });
  const note = (key: string) => (value: string) => updateContactData(id, { [key]: value });

  const known = new Set(DATA_FIELDS.map((f) => f.key));
  const extra = Object.keys(data).filter((k) => !known.has(k) && !k.startsWith('_'));
  const botFields = [
    ...DATA_FIELDS.filter((f) => f.key !== 'nombre'),
    ...extra.map((key) => ({ key, label: key, inputMode: undefined })),
  ];

  return (
    <div className="space-y-6">
      <PropSection title="Cliente">
        <SelectProp label="Tipo" value={contact.client_type} options={CLIENT_TYPES} commit={field('clientType')} />
        <SelectProp label="Etapa" value={contact.stage} options={STAGES} commit={field('stage')} />
        <ChipsProp label="Ramo" value={contact.lines} options={LINES} commit={field('lines')} />
        <PropRow label="Último contacto">
          <p className="px-2 py-1.5 text-[14px] text-neutral-900">
            {lastContact ?? <span className="text-neutral-400">Sin contacto</span>}
          </p>
        </PropRow>
        <DateProp label="Próximo contacto" value={contact.next_contact_on} commit={field('nextContactOn')} />
      </PropSection>

      <PropSection title="Póliza">
        <TextProp
          label="Número"
          value={contact.policy_number ?? ''}
          maxLength={60}
          commit={field('policyNumber')}
        />
        <DateProp label="Inicio" value={contact.policy_start_on} commit={field('policyStartOn')} />
        <TextProp
          label="Coberturas"
          value={contact.coverage ?? ''}
          placeholder="Coberturas o necesidades"
          maxLength={500}
          multiline
          commit={field('coverage')}
        />
      </PropSection>

      {botFields.length > 0 ? (
        <PropSection title="Lo que anotó el asistente">
          {botFields.map((f) => (
            <TextProp
              key={f.key}
              label={f.label}
              value={data[f.key] ?? ''}
              inputMode={f.inputMode}
              commit={note(f.key)}
            />
          ))}
        </PropSection>
      ) : null}
    </div>
  );
}

