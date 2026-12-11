'use client';

// Add a car or a policy to this person: "+ Carro" or "+ Póliza" opens a short form that adds it on ✓.
// Fields left empty on a policy take César's GNP settings (business name, payment channel, discounts).
import { useState, useTransition } from 'react';
import type { JSX } from 'react';
import { addRecordAction } from '@/app/(app)/clientes/portfolio-actions';
import { fieldDef, type Entity } from '@/lib/crm/portfolio-fields';
import { orText, type Portfolio } from '@/lib/crm/portfolio-types';
import { CheckIcon, CloseIcon, IconButton, PlusIcon } from '../icons';
import { FieldInput } from './edit-field';

const CAR = ['brand', 'description', 'model_year', 'vin', 'plates', 'vehicle_type', 'origin'];
const POLICY = [
  'line',
  'insurer',
  'policy_number',
  'start_on',
  'end_on',
  'package',
  'payment_frequency',
  'total_premium',
];

interface FormProps {
  title: string;
  entity: Entity;
  kind: 'vehicle' | 'policy';
  fields: string[];
  contactId: string;
  vehicles?: { id: string; name: string }[];
  agentId?: string | undefined;
  onDone: () => void;
}

function useAddRecord(props: FormProps) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [vehicleId, setVehicleId] = useState('');
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const save = (): void => {
    start(async () => {
      const res = await addRecordAction({
        kind: props.kind,
        fields: values,
        contactId: props.contactId,
        ...(props.kind === 'policy' && vehicleId !== '' ? { vehicleId } : {}),
        ...(props.agentId === undefined ? {} : { agentId: props.agentId }),
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setValues({});
      props.onDone();
    });
  };
  const set = (field: string, value: string): void => {
    setValues((prev) => ({ ...prev, [field]: value }));
  };
  return { values, set, vehicleId, setVehicleId, error, pending, save };
}

function CarSelect(props: {
  vehicles: { id: string; name: string }[];
  value: string;
  onChange: (id: string) => void;
}): JSX.Element {
  return (
    <label className="block text-xs text-neutral-500">
      Carro (opcional)
      <select
        className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900"
        value={props.value}
        onChange={(e) => {
          props.onChange(e.target.value);
        }}
      >
        <option value="">Sin carro</option>
        {props.vehicles.map((v) => (
          <option key={v.id} value={v.id}>
            {v.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function AddForm(props: FormProps & { onClose: () => void }): JSX.Element {
  const form = useAddRecord(props);
  return (
    <div className="space-y-2 rounded-lg border border-neutral-200/80 p-3">
      {props.vehicles === undefined || props.vehicles.length === 0 ? null : (
        <CarSelect vehicles={props.vehicles} value={form.vehicleId} onChange={form.setVehicleId} />
      )}
      {props.fields.map((f) => {
        const def = fieldDef(props.entity, f);
        if (def === undefined) return null;
        return (
          <label key={f} className="block text-xs text-neutral-500">
            {def.label}
            <FieldInput
              def={def}
              value={form.values[f] ?? ''}
              onChange={(v) => {
                form.set(f, v);
              }}
            />
          </label>
        );
      })}
      {form.error === undefined ? null : <p className="text-sm text-red-700">{form.error}</p>}
      <div className="flex justify-end gap-1">
        <IconButton label="Cancelar" onClick={props.onClose}>
          <CloseIcon />
        </IconButton>
        <button
          type="button"
          disabled={form.pending}
          className="press inline-flex items-center gap-1.5 rounded-md bg-neutral-900 px-3 py-1.5 text-sm text-white disabled:opacity-40"
          onClick={form.save}
        >
          <CheckIcon />
          {props.title}
        </button>
      </div>
    </div>
  );
}

const ADD =
  'press inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm text-neutral-600 hover:bg-neutral-100';

function AddButton({ label, onClick }: { label: string; onClick: () => void }): JSX.Element {
  return (
    <button type="button" className={ADD} onClick={onClick}>
      <PlusIcon />
      {label}
    </button>
  );
}

export function AddForms(props: {
  portfolio: Portfolio;
  agentId?: string | undefined;
  only?: 'vehicle' | 'policy' | undefined;
  onDone: () => void;
}): JSX.Element {
  const [open, setOpen] = useState<'vehicle' | 'policy' | null>(null);
  const { person, vehicles } = props.portfolio;
  const showVehicle = props.only === undefined || props.only === 'vehicle';
  const showPolicy = props.only === undefined || props.only === 'policy';
  const cars = vehicles.map((v) => ({
    id: v.id,
    name: orText(
      [v.brand, v.description, v.model_year, v.plates].filter((x) => x !== null).join(' '),
      'Carro sin datos',
    ),
  }));
  const common = {
    contactId: person.id,
    agentId: props.agentId,
    onClose: () => {
      setOpen(null);
    },
    onDone: () => {
      setOpen(null);
      props.onDone();
    },
  };
  return (
    <div className="space-y-2">
      <div className="flex gap-1">
        {showVehicle ? (
          <AddButton
            label="Carro"
            onClick={() => {
              setOpen('vehicle');
            }}
          />
        ) : null}
        {showPolicy ? (
          <AddButton
            label="Póliza"
            onClick={() => {
              setOpen('policy');
            }}
          />
        ) : null}
      </div>
      {showVehicle && open === 'vehicle' ? (
        <AddForm title="Carro" entity="vehicle" kind="vehicle" fields={CAR} {...common} />
      ) : null}
      {showPolicy && open === 'policy' ? (
        <AddForm
          title="Póliza"
          entity="policy"
          kind="policy"
          fields={POLICY}
          vehicles={cars}
          {...common}
        />
      ) : null}
    </div>
  );
}
