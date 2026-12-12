'use client';

// Inline duplicate-vehicle review & merge inside Perfil → Autos.
// Pre-selects the insured vehicle's values by default, lets the agent pick or edit any differing
// field in one click, and merges all policies onto the surviving vehicle via mergeVehiclesAction.
import { useState, useTransition, type JSX } from 'react';
import { mergeVehiclesAction } from '@/app/(app)/clientes/portfolio-actions';
import { fieldDef } from '@/lib/crm/portfolio-fields';
import type { PolicyView } from '@/lib/crm/portfolio-types';
import {
  vehicleInsuranceStatus,
  type DuplicateVehicleGroup,
  type VehicleDuplicateFieldDiff,
} from '@/lib/crm/vehicle-status';
import { CheckIcon } from '../icons';
import { FieldInput } from './edit-field';

function initialSelections(group: DuplicateVehicleGroup): Record<string, string> {
  const recommended =
    group.vehicles.find((v) => v.id === group.recommendedKeepId) ?? group.vehicles[0];
  const values: Record<string, string> = {};
  for (const diff of group.diffs) {
    const recVal = recommended?.[diff.field];
    values[diff.field] =
      recVal !== null && recVal !== undefined && String(recVal).trim() !== ''
        ? String(recVal)
        : (diff.values[0]?.value ?? '');
  }
  return values;
}

function DiffPicker(props: {
  readonly diff: VehicleDuplicateFieldDiff;
  readonly value: string;
  readonly statusByVehicle: ReadonlyMap<string, string>;
  readonly onChange: (next: string) => void;
}): JSX.Element {
  const def = fieldDef('vehicle', props.diff.field);
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-neutral-700">{props.diff.label}</p>
      <div className="flex flex-wrap gap-1.5">
        {props.diff.values.map((option) => {
          const selected = props.value === option.value;
          const badge = props.statusByVehicle.get(option.vehicleId);
          return (
            <button
              key={`${option.vehicleId}:${option.value}`}
              type="button"
              onClick={() => {
                props.onChange(option.value);
              }}
              className={`press inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium tabular-nums transition-colors ${
                selected
                  ? 'border-neutral-900 bg-neutral-900 text-white'
                  : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400'
              }`}
            >
              <span>{option.value}</span>
              {badge === undefined ? null : (
                <span className={selected ? 'text-neutral-300' : 'text-neutral-400'}>
                  · {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {def === undefined ? null : (
        <FieldInput def={def} value={props.value} onChange={props.onChange} />
      )}
    </div>
  );
}

function DuplicateGroupCard(props: {
  readonly group: DuplicateVehicleGroup;
  readonly policies: readonly PolicyView[];
  readonly today: string;
  readonly agentId?: string | undefined;
  readonly onDone: () => void;
}): JSX.Element {
  const { group } = props;
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<string, string>>(() => initialSelections(group));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const statusByVehicle = new Map(
    group.vehicles.map((v) => [v.id, vehicleInsuranceStatus(v, props.policies, props.today).label]),
  );

  function merge(): void {
    setError(null);
    const keepId = group.recommendedKeepId;
    const dropIds = group.vehicles.filter((v) => v.id !== keepId).map((v) => v.id);
    startTransition(async () => {
      for (const dropId of dropIds) {
        const res = await mergeVehiclesAction({
          keepId,
          dropId,
          overrides: values,
          ...(props.agentId === undefined ? {} : { agentId: props.agentId }),
        });
        if (!res.ok) {
          setError(res.error);
          return;
        }
      }
      setOpen(false);
      props.onDone();
    });
  }

  return (
    <div className="rounded-lg border border-amber-200/80 bg-amber-50/60 px-3 py-2.5 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium text-amber-950">Posible auto duplicado</p>
          <p className="truncate text-xs text-amber-900/80">
            {group.summary} · {group.reason === 'same_plates' ? 'mismas placas' : 'serie parecida'}
          </p>
        </div>
        {open ? null : (
          <button
            type="button"
            onClick={() => {
              setOpen(true);
            }}
            className="press shrink-0 rounded-md border border-amber-300 bg-white px-2.5 py-1 text-xs font-medium text-amber-950 hover:bg-amber-100/60"
          >
            Unir autos
          </button>
        )}
      </div>

      {open ? (
        <div className="mt-3 space-y-3 border-t border-amber-200/70 pt-3">
          {group.diffs.length === 0 ? (
            <p className="text-xs text-amber-950">
              Ambos registros tienen los mismos datos. Al unirlos se conservará uno solo con todas
              sus pólizas.
            </p>
          ) : (
            <div className="space-y-3">
              {group.diffs.map((diff) => (
                <DiffPicker
                  key={diff.field}
                  diff={diff}
                  value={values[diff.field] ?? ''}
                  statusByVehicle={statusByVehicle}
                  onChange={(next) => {
                    setValues((prev) => ({ ...prev, [diff.field]: next }));
                  }}
                />
              ))}
            </div>
          )}
          <p className="text-xs text-amber-900/80">
            Las pólizas de ambos autos pasarán al auto que conserves.
          </p>
          {error === null ? null : (
            <p role="alert" className="text-xs text-red-700">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setOpen(false);
                setError(null);
              }}
              className="press rounded-md px-2.5 py-1.5 text-xs font-medium text-neutral-600 hover:bg-amber-100/70 disabled:opacity-40"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={merge}
              className="press inline-flex items-center gap-1.5 rounded-md bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-40"
            >
              <CheckIcon />
              {pending ? 'Uniendo…' : 'Unir en uno'}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function VehicleDuplicateMergeList(props: {
  readonly groups: readonly DuplicateVehicleGroup[];
  readonly policies: readonly PolicyView[];
  readonly today: string;
  readonly agentId?: string | undefined;
  readonly onDone: () => void;
}): JSX.Element | null {
  if (props.groups.length === 0) return null;
  return (
    <div className="space-y-2">
      {props.groups.map((group) => (
        <DuplicateGroupCard
          key={group.key}
          group={group}
          policies={props.policies}
          today={props.today}
          agentId={props.agentId}
          onDone={props.onDone}
        />
      ))}
    </div>
  );
}
