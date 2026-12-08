'use client';

// Step 2: the client as the card will show them, every field editable, and ✓ Confirmar at the bottom.
import type { JSX } from 'react';
import {
  MAX_POLICIES,
  POLICY_FIELDS,
  VEHICLE_FIELDS,
  type ExistingClient,
} from '@/lib/crm/new-client';
import { CheckIcon } from '../icons';
import { PropSection } from '../props';
import type { DraftState, Target } from './draft';
import { DraftFields, PhoneField, type OnEdit } from './review-fields';

const PERSON = [
  'first_names',
  'last_name_1',
  'last_name_2',
  'birth_date',
  'gender',
  'curp',
  'rfc',
] as const;
const ADDRESS = [
  'street',
  'ext_number',
  'int_number',
  'colony',
  'postal_code',
  'municipality',
  'state',
  'country',
] as const;

export interface ReviewProps {
  state: DraftState;
  matches: readonly ExistingClient[];
  /** The existing client this draft completes, if the agent chose one. */
  existing: ExistingClient | undefined;
  error: string | undefined;
  saving: boolean;
  onEdit: OnEdit;
  onPhone: (part: 'countryCode' | 'number', value: string) => void;
  onAddPolicy: () => void;
  onExisting: (client: ExistingClient | undefined) => void;
  onConfirm: () => void;
}

export function ReviewStep(props: ReviewProps): JSX.Element {
  const { draft } = props.state;
  const person: Target = { group: 'person' };
  return (
    <div className="space-y-6">
      <ExistingBanner {...props} />
      <PropSection title="Persona">
        <DraftFields
          entity="contact"
          fields={PERSON}
          target={person}
          values={draft.person}
          state={props.state}
          onEdit={props.onEdit}
        />
      </PropSection>
      <PropSection title="Contacto">
        <div className="grid gap-3 sm:grid-cols-2">
          <PhoneField
            {...draft.phone}
            required={props.existing === undefined}
            onChange={props.onPhone}
          />
          <DraftFields
            entity="contact"
            fields={['email']}
            target={person}
            values={draft.person}
            state={props.state}
            onEdit={props.onEdit}
          />
        </div>
      </PropSection>
      <PropSection title="Domicilio">
        <DraftFields
          entity="contact"
          fields={ADDRESS}
          target={person}
          values={draft.person}
          state={props.state}
          onEdit={props.onEdit}
        />
      </PropSection>
      {draft.policies.map((policy, index) => (
        <PolicyFields key={index} {...props} index={index} />
      ))}
      {draft.policies.length < MAX_POLICIES ? (
        <button
          type="button"
          className="text-[13px] text-neutral-500 underline underline-offset-2"
          onClick={props.onAddPolicy}
        >
          + Otra póliza
        </button>
      ) : null}
      <ConfirmBar {...props} />
    </div>
  );
}

function PolicyFields(props: ReviewProps & { index: number }): JSX.Element {
  const policy = props.state.draft.policies[props.index];
  const title = props.index === 0 ? 'Póliza' : `Póliza ${String(props.index + 1)}`;
  if (policy === undefined) return <></>;
  return (
    <>
      <PropSection title={title}>
        <DraftFields
          entity="policy"
          fields={POLICY_FIELDS}
          target={{ group: 'fields', index: props.index }}
          values={policy.fields}
          state={props.state}
          onEdit={props.onEdit}
        />
      </PropSection>
      {policy.fields['line'] === 'autos' ? (
        <PropSection title="Carro">
          <DraftFields
            entity="vehicle"
            fields={VEHICLE_FIELDS}
            target={{ group: 'vehicle', index: props.index }}
            values={policy.vehicle}
            state={props.state}
            onEdit={props.onEdit}
          />
        </PropSection>
      ) : null}
    </>
  );
}

function ExistingBanner(props: ReviewProps): JSX.Element | null {
  if (props.existing !== undefined)
    return (
      <div role="status" className="rounded-lg bg-neutral-100 px-4 py-3 text-sm">
        Se completará a <strong>{props.existing.name}</strong>. Solo se llenan sus datos vacíos.{' '}
        <button
          type="button"
          className="underline underline-offset-2"
          onClick={() => {
            props.onExisting(undefined);
          }}
        >
          Crear nuevo
        </button>
      </div>
    );
  const match = props.matches[0];
  if (match === undefined) return null;
  return (
    <div role="status" className="space-y-2 rounded-lg bg-amber-50 px-4 py-3 text-sm">
      <p>
        Parece que ya existe: <strong>{match.name}</strong> ({match.reason.toLowerCase()}).
      </p>
      <button
        type="button"
        className="press rounded-md border border-amber-300 bg-white px-3 py-1.5"
        onClick={() => {
          props.onExisting(match);
        }}
      >
        Completar a {match.name}
      </button>
    </div>
  );
}

function ConfirmBar(props: ReviewProps): JSX.Element {
  return (
    <div className="sticky bottom-0 -mx-5 space-y-2 border-t border-neutral-200 bg-white px-5 py-3">
      {props.error === undefined ? null : (
        <p role="alert" className="text-sm text-red-700">
          {props.error}
        </p>
      )}
      <button
        type="button"
        disabled={props.saving}
        className="press inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-neutral-900 px-3 py-2.5 text-sm font-medium text-white disabled:opacity-40"
        onClick={props.onConfirm}
      >
        <CheckIcon />
        {props.saving ? 'Guardando…' : 'Confirmar'}
      </button>
    </div>
  );
}
