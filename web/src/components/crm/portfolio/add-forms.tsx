'use client';

// Add a car or a policy to this person. Each form shows what will be created and asks to confirm.
// Fields left empty on a policy take César's GNP settings (business name, payment channel, discounts).
import { useState, useTransition } from 'react';
import type { JSX } from 'react';
import { addRecordAction } from '@/app/(app)/clientes/portfolio-actions';
import { fieldDef, type Entity } from '@/lib/crm/portfolio-fields';
import { orText, type Portfolio } from '@/lib/crm/portfolio-types';
import { FieldInput } from './edit-field';

const CAR = ['brand', 'description', 'model_year', 'vin', 'plates', 'vehicle_type', 'origin'];
const POLICY = [
  'insurer',
  'policy_number',
  'start_on',
  'end_on',
  'package',
  'payment_frequency',
  'total_premium',
];

function AddForm(props: {
  title: string;
  entity: Entity;
  kind: 'vehicle' | 'policy';
  fields: string[];
  contactId: string;
  vehicles?: { id: string; name: string }[];
  agentId?: string | undefined;
  onDone: () => void;
}): JSX.Element {
  const [values, setValues] = useState<Record<string, string>>({});
  const [vehicleId, setVehicleId] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const save = (): void => {
    start(async () => {
      const res = await addRecordAction({
        kind: props.kind,
        fields: values,
        contactId: props.contactId,
        ...(props.kind === 'policy' ? { vehicleId } : {}),
        ...(props.agentId === undefined ? {} : { agentId: props.agentId }),
      });
      setConfirming(false);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setValues({});
      props.onDone();
    });
  };
  return (
    <details className="rounded-lg border border-dashed border-neutral-300 px-3 py-2">
      <summary className="cursor-pointer text-sm">{props.title}</summary>
      <div className="mt-2 space-y-2">
        {props.vehicles === undefined ? null : (
          <select
            className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm"
            value={vehicleId}
            onChange={(e) => {
              setVehicleId(e.target.value);
            }}
          >
            <option value="">Elige el carro</option>
            {props.vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        )}
        {props.fields.map((f) => {
          const def = fieldDef(props.entity, f);
          if (def === undefined) return null;
          return (
            <label key={f} className="block text-xs text-neutral-500">
              {def.label}
              <FieldInput
                def={def}
                value={values[f] ?? ''}
                onChange={(v) => {
                  setValues((prev) => ({ ...prev, [f]: v }));
                }}
              />
            </label>
          );
        })}
        {error === undefined ? null : <p className="text-sm text-red-700">{error}</p>}
        {confirming ? (
          <div className="flex items-center gap-2 text-sm">
            <span>¿Confirmas {props.title.toLowerCase()}?</span>
            <button
              type="button"
              className="rounded-md px-2 py-1"
              onClick={() => {
                setConfirming(false);
              }}
            >
              No
            </button>
            <button
              type="button"
              disabled={pending}
              className="rounded-md bg-neutral-900 px-2 py-1 text-white"
              onClick={save}
            >
              {pending ? 'Guardando…' : 'Sí, agregar'}
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={props.kind === 'policy' && vehicleId === ''}
            className="rounded-md bg-neutral-900 px-3 py-1.5 text-sm text-white disabled:opacity-40"
            onClick={() => {
              setConfirming(true);
            }}
          >
            Agregar
          </button>
        )}
      </div>
    </details>
  );
}

export function AddForms(props: {
  portfolio: Portfolio;
  agentId?: string | undefined;
  onDone: () => void;
}): JSX.Element {
  const { person, vehicles } = props.portfolio;
  const cars = vehicles.map((v) => ({
    id: v.id,
    name: orText(
      [v.brand, v.description, v.model_year, v.plates].filter((x) => x !== null).join(' '),
      'Carro sin datos',
    ),
  }));
  return (
    <div className="space-y-2">
      <AddForm
        title="Agregar carro"
        entity="vehicle"
        kind="vehicle"
        fields={CAR}
        contactId={person.id}
        agentId={props.agentId}
        onDone={props.onDone}
      />
      <AddForm
        title="Agregar póliza"
        entity="policy"
        kind="policy"
        fields={POLICY}
        contactId={person.id}
        vehicles={cars}
        agentId={props.agentId}
        onDone={props.onDone}
      />
    </div>
  );
}
