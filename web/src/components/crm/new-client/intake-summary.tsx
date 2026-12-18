import { useEffect, useId, useRef, type JSX, type ReactNode } from 'react';
import { POLICY_FIELDS, VEHICLE_FIELDS } from '@/lib/crm/new-client';
import { fieldDef, parseFieldValue, showValue } from '@/lib/crm/portfolio-fields';
import { Button } from '../controls/button';
import { CarIcon, PinIcon, PolicyIcon, UserIcon } from '../icons';
import { fieldKey, type DraftState } from './draft';
import type { IntakeMode, IntakeStep } from './intake-flow';

export function filled(values: Readonly<Record<string, string>>): boolean {
  return Object.values(values).some((value) => value.trim() !== '');
}

export function fullName(state: DraftState): string {
  const { person } = state.draft;
  return [person['first_names'], person['last_name_1'], person['last_name_2']]
    .filter(Boolean)
    .join(' ')
    .trim();
}

export function addressText(state: DraftState): string {
  const { person } = state.draft;
  const street = [person['street'], person['ext_number'], person['int_number']]
    .filter(Boolean)
    .join(' ');
  return [
    street,
    person['colony'],
    person['municipality'],
    person['state'],
    person['postal_code'],
    person['country'],
  ]
    .filter(Boolean)
    .join(', ');
}

export function vehicleText(state: DraftState): string {
  const car = state.draft.policies[0]?.vehicle;
  if (car === undefined || !filled(car)) return '';
  const label = [car['brand'], car['model_year'], car['plates'] ?? car['vin']]
    .filter(Boolean)
    .join(' · ');
  return label === '' ? 'Datos capturados' : label;
}

export function PolicyDataSummary({ state }: { state: DraftState }): JSX.Element | null {
  const groups = state.draft.policies.flatMap(
    (item, index) =>
      [
        { entity: 'policy', group: 'fields', index, fields: POLICY_FIELDS, values: item.fields },
        {
          entity: 'vehicle',
          group: 'vehicle',
          index,
          fields: VEHICLE_FIELDS,
          values: item.vehicle,
        },
      ] as const,
  );
  const rows = groups.flatMap(({ entity, group, index, fields, values }) =>
    fields.flatMap((field) => {
      const value = values[field];
      if (value === undefined || value.trim() === '') return [];
      const def = fieldDef(entity, field);
      if (def === undefined) return [];
      const key = fieldKey({ group, index }, field);
      const parsed = parseFieldValue(def, value);
      return [
        {
          key,
          label: def.label,
          value: parsed.ok ? showValue(def, parsed.value) : value,
          review: !parsed.ok || state.review.has(key) || state.alternatives[key] !== undefined,
        },
      ];
    }),
  );
  if (rows.length === 0) return null;
  return (
    <dl className="grid gap-x-4 gap-y-1.5 text-sm sm:grid-cols-[auto_minmax(0,1fr)]">
      {rows.map(({ key, label, value, review }) => (
        <div key={key} className="grid grid-cols-[auto_1fr] gap-3 sm:contents">
          <dt className="text-neutral-600">{label}</dt>
          <dd className="min-w-0 break-words text-neutral-900">
            {value}
            {review ? <span className="ml-2 text-xs text-amber-800">Revisa</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function IntakeDataDisclosure(props: {
  open: boolean;
  label: string;
  onToggle: () => void;
  preview: ReactNode;
  children: ReactNode;
}): JSX.Element {
  const id = useId();
  const editor = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (props.open)
      editor.current
        ?.querySelector<HTMLElement>('input:not(:disabled),select:not(:disabled)')
        ?.focus();
  }, [props.open]);
  return (
    <div className="mt-3 text-sm">
      {!props.open && props.preview !== '' ? (
        <div className="text-neutral-700">{props.preview}</div>
      ) : null}
      <Button
        variant="link"
        size="sm"
        className="-ml-2.5"
        aria-controls={id}
        aria-expanded={props.open}
        onClick={props.onToggle}
      >
        {props.open ? 'Ocultar campos' : props.label}
      </Button>
      <div id={id} ref={editor} hidden={!props.open}>
        {props.open ? props.children : null}
      </div>
    </div>
  );
}

export function ProfileSummary(props: {
  state: DraftState;
  mode: IntakeMode;
  onEditStep: (step: IntakeStep) => void;
}): JSX.Element {
  const { state } = props;
  const policies = state.draft.policies.filter((item) => filled(item.fields));
  return (
    <dl className="divide-y divide-neutral-200 border-y border-neutral-200">
      <SummaryRow
        title="Identidad"
        icon={<UserIcon />}
        value={[fullName(state), state.draft.phone.number].filter(Boolean).join(' · ')}
        onEdit={() => {
          props.onEditStep('identity');
        }}
      />
      <SummaryRow
        title="Domicilio"
        icon={<PinIcon />}
        value={addressText(state)}
        onEdit={() => {
          props.onEditStep('address');
        }}
      />
      <SummaryRow
        title="Auto"
        icon={<CarIcon />}
        value={vehicleText(state)}
        onEdit={() => {
          props.onEditStep('vehicle');
        }}
      />
      {props.mode === 'client' ? (
        <SummaryRow
          title="Pólizas"
          icon={<PolicyIcon />}
          value={policies
            .map(({ fields }) =>
              [fields['insurer'], fields['policy_number']].filter(Boolean).join(' '),
            )
            .join(' · ')}
          onEdit={() => {
            props.onEditStep('policy');
          }}
        />
      ) : null}
    </dl>
  );
}

function SummaryRow(props: {
  title: string;
  icon: ReactNode;
  value: string;
  onEdit: () => void;
}): JSX.Element {
  return (
    <div className="flex items-start gap-3 py-3 text-sm">
      <dt className="flex w-24 shrink-0 items-center gap-2 font-medium text-neutral-800 sm:w-28">
        {props.icon}
        {props.title}
      </dt>
      <dd className="min-w-0 flex-1 break-words text-neutral-600">
        {props.value === '' ? 'Pendiente' : props.value}
      </dd>
      <Button
        variant="link"
        size="sm"
        className="-my-1.5 shrink-0"
        aria-label={`Editar ${props.title.toLowerCase()}`}
        onClick={props.onEdit}
      >
        Editar
      </Button>
    </div>
  );
}
