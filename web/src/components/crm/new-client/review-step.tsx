'use client';

// Step 2: the client as the card will show them, every field editable, and ✓ Confirmar at the bottom.
// Same sections, icons and inputs as the policy details on the card.
import { useState, type JSX } from 'react';
import type { Portfolio } from '@/lib/crm/portfolio-types';
import { vehicleLabel } from '../portfolio/vehicle-label';
import type { Slot } from './use-document-reader';
import {
  MAX_POLICIES,
  POLICY_FIELDS,
  VEHICLE_FIELDS,
  type ExistingClient,
} from '@/lib/crm/new-client';
import { Button } from '../controls/button';
import { PropRow } from '../controls/field';
import { FormSection } from '../controls/form-section';
import { SelectInput } from '../controls/select-input';
import { CarIcon, CheckIcon, PhoneIcon, PinIcon, PlusIcon, UserIcon } from '../icons';
import { policyCreationSections } from '../portfolio/policy-sections';
import type { DraftState } from './draft';
import { ADDRESS_FIELDS } from './intake-flow';
import { DraftField, DraftFields, PhoneField, type OnEdit } from './review-fields';
import { IntakeGender } from './intake-gender';

const IDENTITY_FIELDS = ['last_name_1', 'last_name_2', 'birth_date', 'curp', 'rfc'] as const;

export interface ReviewProps {
  state: DraftState;
  matches: readonly ExistingClient[];
  portfolio?: Portfolio | undefined;
  fixedExisting?: boolean | undefined;
  policyOnly?: boolean | undefined;
  uploadedSlots?: readonly Slot[] | undefined;
  onSelectVehicle?: ((index: number, id: string) => void) | undefined;
  /** The existing client this draft completes, if the agent chose one. */
  existing: ExistingClient | undefined;
  error: string | undefined;
  saving: boolean;
  allowRemote?: boolean | undefined;
  onEdit: OnEdit;
  onPhone: (part: 'countryCode' | 'number', value: string) => void;
  onAddPolicy: () => void;
  onExisting: (client: ExistingClient | undefined) => void;
  onConfirm: () => void;
}

export function ReviewStep(props: ReviewProps): JSX.Element {
  const slots = props.uploadedSlots ?? [];
  const all = props.policyOnly !== true && (props.existing === undefined || slots.length === 0);
  const showPerson = all || slots.includes('ine');
  const showAddress = showPerson || slots.includes('domicilio');
  const showVehicle = slots.some((slot) => slot === 'tarjeta' || slot === 'factura');
  const showPolicy = all || props.policyOnly === true || slots.includes('poliza');
  return (
    <div className="@container">
      <ExistingBanner {...props} />
      {showPerson ? <IdentityFields {...props} required={props.existing === undefined} /> : null}
      {showAddress ? <AddressFields {...props} /> : null}
      <PolicyEditor
        {...props}
        showPolicy={showPolicy}
        allowVehicle={all || showVehicle}
        showVehicle={showVehicle}
        allowMore={showPolicy}
      />
      <ConfirmBar {...props} />
    </div>
  );
}

type PersonEditorProps = Pick<
  ReviewProps,
  'state' | 'portfolio' | 'onEdit' | 'onPhone' | 'allowRemote'
>;

export function IdentityFields(props: PersonEditorProps & { required?: boolean }): JSX.Element {
  const { draft } = props.state;
  const [nameFocused, setNameFocused] = useState(false);
  const shared = {
    entity: 'contact',
    target: { group: 'person' },
    values: draft.person,
    state: props.state,
    onEdit: props.onEdit,
  } as const;
  return (
    <>
      <FormSection title="Persona" Icon={UserIcon}>
        <DraftFields
          {...shared}
          fields={IDENTITY_FIELDS}
          lead={
            <div className="flex items-start gap-2">
              <div
                className="min-w-0 flex-1"
                onFocus={() => {
                  setNameFocused(true);
                }}
                onBlur={() => {
                  setNameFocused(false);
                }}
              >
                <DraftField {...shared} field="first_names" />
              </div>
              <div className="mt-[18px] shrink-0">
                <IntakeGender {...props} allowRemote={props.allowRemote === true && !nameFocused} />
              </div>
            </div>
          }
        />
      </FormSection>
      <FormSection title="Contacto" Icon={PhoneIcon}>
        <DraftFields
          {...shared}
          fields={['email']}
          lead={
            <PhoneField
              {...draft.phone}
              stored={props.portfolio?.person.phone}
              required={props.required ?? draft.existingContactId === undefined}
              onChange={props.onPhone}
            />
          }
        />
      </FormSection>
    </>
  );
}

export function AddressFields(props: Pick<ReviewProps, 'state' | 'onEdit'>): JSX.Element {
  return (
    <FormSection title="Domicilio" Icon={PinIcon}>
      <DraftFields
        entity="contact"
        fields={ADDRESS_FIELDS}
        target={{ group: 'person' }}
        values={props.state.draft.person}
        state={props.state}
        onEdit={props.onEdit}
      />
    </FormSection>
  );
}

type PolicyEditorProps = Pick<
  ReviewProps,
  'state' | 'portfolio' | 'onEdit' | 'onSelectVehicle' | 'onAddPolicy'
> & {
  showPolicy: boolean;
  showVehicle: boolean;
  allowVehicle: boolean;
  hideVehicle?: boolean;
  allowMore?: boolean;
  uploadedSlots?: readonly Slot[] | undefined;
};

export function PolicyEditor(props: PolicyEditorProps): JSX.Element {
  const count = props.state.draft.policies.length;
  return (
    <>
      {props.state.draft.policies.map((_, index) => (
        <PolicyFields
          key={index}
          {...props}
          index={index}
          showVehicle={props.showVehicle && index === 0}
        />
      ))}
      {props.allowMore === true && count < MAX_POLICIES ? (
        <div className="pb-4">
          <Button variant="ghost" size="sm" icon={<PlusIcon />} onClick={props.onAddPolicy}>
            Otra póliza
          </Button>
        </div>
      ) : null}
    </>
  );
}

function PolicyFields(props: PolicyEditorProps & { index: number }): JSX.Element {
  const [expanded, setExpanded] = useState(false);
  const policy = props.state.draft.policies[props.index];
  if (policy === undefined) return <></>;
  const vehicles = props.portfolio?.vehicles ?? [];
  const several = props.state.draft.policies.length > 1;
  const showCar =
    props.showVehicle ||
    expanded ||
    policy.standaloneVehicle === true ||
    policy.fields['line'] === 'autos';

  return (
    <>
      {props.showPolicy ? (
        <>
          {several ? (
            <h3 className="border-t border-neutral-200/70 pt-4 text-sm font-semibold">
              Póliza {props.index + 1}
            </h3>
          ) : null}
          {policy.existingPolicyId !== undefined ? (
            <p className="pt-2 text-sm text-neutral-600">
              {props.uploadedSlots?.includes('poliza') === true
                ? 'El archivo se agregará a la póliza'
                : 'Actualizarás la póliza'}{' '}
              {policy.fields['policy_number']}.
            </p>
          ) : null}
          {policyCreationSections(POLICY_FIELDS).map(({ title, Icon, fields }) => (
            <FormSection key={title} title={title} Icon={Icon}>
              <DraftFields
                entity="policy"
                fields={fields}
                target={{ group: 'fields', index: props.index }}
                values={policy.fields}
                state={props.state}
                onEdit={props.onEdit}
              />
            </FormSection>
          ))}
        </>
      ) : null}
      {props.hideVehicle === true ? null : showCar ? (
        <FormSection title="Carro" Icon={CarIcon}>
          {vehicles.length > 0 ? (
            <div className="mb-2.5">
              <PropRow label="Vincular con un auto" stacked>
                <SelectInput
                  label="Vincular con un auto"
                  value={policy.existingVehicleId ?? ''}
                  options={[
                    { value: '', label: 'Auto nuevo' },
                    ...vehicles.map((car) => ({
                      value: car.id,
                      label: carName(car),
                    })),
                  ]}
                  onChange={(id) => props.onSelectVehicle?.(props.index, id)}
                />
              </PropRow>
            </div>
          ) : null}
          <DraftFields
            entity="vehicle"
            fields={VEHICLE_FIELDS}
            target={{ group: 'vehicle', index: props.index }}
            values={policy.vehicle}
            state={props.state}
            onEdit={props.onEdit}
          />
        </FormSection>
      ) : props.allowVehicle ? (
        <div className="pb-4">
          <Button
            variant="ghost"
            size="sm"
            icon={<PlusIcon />}
            onClick={() => {
              setExpanded(true);
            }}
          >
            Agregar auto
          </Button>
        </div>
      ) : null}
    </>
  );
}

function carName(car: Parameters<typeof vehicleLabel>[0] & { vin?: string | null }): string {
  const label = vehicleLabel(car);
  return label !== '' ? label : (car.vin ?? 'Auto sin datos');
}

function ExistingBanner(props: ReviewProps): JSX.Element | null {
  if (props.existing !== undefined)
    return (
      <div
        role="status"
        className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-neutral-100 px-4 py-3 text-sm"
      >
        <span>
          Se guardará en la ficha de <strong>{props.existing.name}</strong>.
        </span>
        {props.fixedExisting === true ? null : (
          <Button
            variant="link"
            size="sm"
            onClick={() => {
              props.onExisting(undefined);
            }}
          >
            Crear nuevo
          </Button>
        )}
      </div>
    );
  const match = props.matches[0];
  if (match === undefined) return null;
  return (
    <div role="status" className="space-y-2 rounded-lg bg-amber-50 px-4 py-3 text-sm">
      <p>
        Parece que ya existe: <strong>{match.name}</strong> ({match.reason.toLowerCase()}).
      </p>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => {
          props.onExisting(match);
        }}
      >
        Completar a {match.name}
      </Button>
    </div>
  );
}

function ConfirmBar(props: ReviewProps): JSX.Element {
  const fileCount = props.uploadedSlots?.length ?? 0;
  return (
    <div className="sticky bottom-0 -mx-5 space-y-2 border-t border-neutral-200 bg-white px-5 py-3">
      {fileCount > 0 ? (
        <p className="text-xs text-neutral-500">
          {fileCount === 1
            ? 'Se guardará 1 archivo original en la ficha.'
            : `Se guardarán ${String(fileCount)} archivos originales en la ficha.`}
        </p>
      ) : null}
      {props.error === undefined ? null : (
        <p role="alert" className="text-sm text-red-700">
          {props.error}
        </p>
      )}
      <Button
        variant="primary"
        block
        disabled={props.saving}
        icon={<CheckIcon />}
        onClick={props.onConfirm}
      >
        {props.saving ? 'Guardando…' : 'Confirmar'}
      </Button>
    </div>
  );
}
