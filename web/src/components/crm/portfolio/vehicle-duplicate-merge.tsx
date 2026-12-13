'use client';

// Quiet, high-clarity duplicate-vehicle review & merge inside Perfil → Autos.
// Aligns differing values vertically (monospace for codes like VIN/plates) so 1-2 char typos
// stand out immediately on a clean white surface, auto-merges identical duplicates, and keeps
// custom editing tucked behind a progressive toggle.
import { useEffect, useRef, useState, useSyncExternalStore, useTransition, type JSX } from 'react';
import { mergeVehiclesAction } from '@/app/(app)/clientes/portfolio-actions';
import { fieldDef } from '@/lib/crm/portfolio-fields';
import type { PolicyView } from '@/lib/crm/portfolio-types';
import {
  diffTextSegments,
  vehicleInsuranceStatus,
  type DuplicateVehicleGroup,
  type VehicleDuplicateFieldDiff,
  type VehicleStatus,
} from '@/lib/crm/vehicle-status';
import { CheckCircleIcon, CheckIcon, WarningIcon, XCircleIcon } from '../icons';
import { FieldControl } from '../controls/field-control';

const CODE_FIELDS = new Set(['vin', 'plates', 'engine_number', 'gnp_catalog_key']);
const IGNORED_DUPLICATE_EVENT = 'crm:vehicle-duplicate-ignored';

function subscribeToIgnoredDuplicates(onChange: () => void): () => void {
  window.addEventListener('storage', onChange);
  window.addEventListener(IGNORED_DUPLICATE_EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(IGNORED_DUPLICATE_EVENT, onChange);
  };
}

function isIgnoredDuplicate(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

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

function StatusBadge({ status }: { readonly status: VehicleStatus | undefined }): JSX.Element {
  const isInsured = status?.kind === 'asegurado';
  const color = isInsured
    ? 'text-emerald-700'
    : status?.tone === 'red'
      ? 'text-red-700'
      : 'text-neutral-500';
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 text-xs font-medium ${color}`}>
      <span className="inline-flex scale-[0.875] items-center">
        {isInsured ? <CheckCircleIcon /> : <XCircleIcon />}
      </span>
      <span>{status?.label ?? 'Sin estado'}</span>
    </span>
  );
}

function DiffText(props: {
  readonly value: string;
  readonly compareTo: string;
  readonly isCode: boolean;
}): JSX.Element {
  const segments = diffTextSegments(props.value, props.compareTo);
  return (
    <span
      className={
        props.isCode
          ? 'font-mono text-[12.5px] tracking-tight text-neutral-800'
          : 'text-[13px] text-neutral-800'
      }
    >
      {segments.map((seg, i) =>
        seg.diff ? (
          <mark
            key={i}
            className="rounded-[3px] bg-amber-100 px-0.5 font-semibold text-neutral-950"
          >
            {seg.text}
          </mark>
        ) : (
          <span key={i}>{seg.text}</span>
        ),
      )}
    </span>
  );
}

function StaticComparison(props: {
  readonly diffs: readonly VehicleDuplicateFieldDiff[];
  readonly statusByVehicle: ReadonlyMap<string, VehicleStatus>;
}): JSX.Element {
  return (
    <div className="divide-y divide-neutral-100 border-t border-neutral-100 px-3.5 py-2.5">
      {props.diffs.map((diff) => {
        const isCode = CODE_FIELDS.has(diff.field);
        const primary = diff.values[0]?.value ?? '';
        const secondary = diff.values[1]?.value ?? primary;
        return (
          <div key={diff.field} className="space-y-1.5 py-1 first:pt-0 last:pb-0">
            <p className="text-[11px] font-medium tracking-wide text-neutral-400 uppercase">
              Difiere en {diff.label}
            </p>
            <div className="space-y-1">
              {diff.values.map((option, idx) => (
                <div
                  key={`${option.vehicleId}:${option.value}`}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md bg-neutral-50/80 px-2.5 py-1.5"
                >
                  <span className="min-w-0 truncate">
                    <DiffText
                      value={option.value}
                      compareTo={idx === 0 ? secondary : primary}
                      isCode={isCode}
                    />
                  </span>
                  <StatusBadge status={props.statusByVehicle.get(option.vehicleId)} />
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function SelectableDiffField(props: {
  readonly diff: VehicleDuplicateFieldDiff;
  readonly value: string;
  readonly statusByVehicle: ReadonlyMap<string, VehicleStatus>;
  readonly onChange: (next: string) => void;
}): JSX.Element {
  const [editingCustom, setEditingCustom] = useState(false);
  const def = fieldDef('vehicle', props.diff.field);
  const isCode = CODE_FIELDS.has(props.diff.field);
  const primary = props.diff.values[0]?.value ?? '';
  const secondary = props.diff.values[1]?.value ?? primary;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-medium tracking-wide text-neutral-400 uppercase">
          Elige {props.diff.label}
        </p>
        {def === undefined ? null : (
          <button
            type="button"
            onClick={() => {
              setEditingCustom((prev) => !prev);
            }}
            className="text-xs font-medium text-neutral-500 transition-colors hover:text-neutral-900"
          >
            {editingCustom ? 'Ocultar edición' : 'Corregir a mano'}
          </button>
        )}
      </div>

      <div className="space-y-1.5" role="radiogroup" aria-label={props.diff.label}>
        {props.diff.values.map((option, idx) => {
          const selected = props.value === option.value;
          return (
            <button
              key={`${option.vehicleId}:${option.value}`}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => {
                props.onChange(option.value);
              }}
              className={`press grid w-full grid-cols-[16px_minmax(0,1fr)_auto] items-center gap-2.5 rounded-md border px-2.5 py-2 text-left transition-colors ${
                selected
                  ? 'border-neutral-900 bg-neutral-50'
                  : 'border-neutral-200 bg-white hover:border-neutral-300 hover:bg-neutral-50/50'
              }`}
            >
              <span
                aria-hidden
                className={`inline-flex h-4 w-4 items-center justify-center rounded-full border transition-colors ${
                  selected ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-300'
                }`}
              >
                {selected ? <span className="h-1.5 w-1.5 rounded-full bg-white" /> : null}
              </span>
              <span className="min-w-0 truncate">
                <DiffText
                  value={option.value}
                  compareTo={idx === 0 ? secondary : primary}
                  isCode={isCode}
                />
              </span>
              <StatusBadge status={props.statusByVehicle.get(option.vehicleId)} />
            </button>
          );
        })}
      </div>

      {editingCustom && def !== undefined ? (
        <div className="pt-1">
          <FieldControl
            def={def}
            value={props.value}
            bare
            onChange={(next) => {
              props.onChange(next);
            }}
          />
        </div>
      ) : null}
    </div>
  );
}

function DuplicateGroupCard(props: {
  readonly group: DuplicateVehicleGroup;
  readonly policies: readonly PolicyView[];
  readonly today: string;
  readonly agentId?: string | undefined;
  readonly onDone: () => void;
}): JSX.Element | null {
  const { group, agentId, onDone } = props;
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<string, string>>(() => initialSelections(group));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const autoMergedRef = useRef(false);
  const [ignoredHere, setIgnoredHere] = useState(false);
  const storageKey = `crm:ignored-vehicle-duplicate:${group.key}`;
  const ignoredInBrowser = useSyncExternalStore(
    subscribeToIgnoredDuplicates,
    () => isIgnoredDuplicate(storageKey),
    () => false,
  );

  const statusByVehicle = new Map<string, VehicleStatus>(
    group.vehicles.map((v) => [v.id, vehicleInsuranceStatus(v, props.policies, props.today)]),
  );

  // Sure duplicates with zero differing fields merge automatically without asking the agent.
  useEffect(() => {
    if (group.diffs.length > 0 || autoMergedRef.current) return;
    autoMergedRef.current = true;
    const keepId = group.recommendedKeepId;
    const dropIds = group.vehicles.filter((v) => v.id !== keepId).map((v) => v.id);
    startTransition(async () => {
      for (const dropId of dropIds) {
        const res = await mergeVehiclesAction({
          keepId,
          dropId,
          overrides: {},
          ...(agentId === undefined ? {} : { agentId }),
        });
        if (!res.ok) {
          setError(res.error);
          return;
        }
      }
      onDone();
    });
  }, [agentId, group, onDone]);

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
          ...(agentId === undefined ? {} : { agentId }),
        });
        if (!res.ok) {
          setError(res.error);
          return;
        }
      }
      setOpen(false);
      onDone();
    });
  }

  function ignore(): void {
    setIgnoredHere(true);
    try {
      window.localStorage.setItem(storageKey, '1');
      window.dispatchEvent(new Event(IGNORED_DUPLICATE_EVENT));
    } catch {
      // The current card still closes if browser storage is unavailable.
    }
  }

  if (group.diffs.length > 0 && (ignoredHere || ignoredInBrowser)) return null;

  if (group.diffs.length === 0 && error === null) {
    return (
      <p role="status" className="rounded-lg bg-neutral-50 px-3 py-2 text-xs text-neutral-500">
        Uniendo auto duplicado idéntico…
      </p>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border border-neutral-200 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 text-amber-800">
            <WarningIcon />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-neutral-900">
              Posible auto duplicado
            </p>
          </div>
        </div>
        {open ? (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              setOpen(false);
              setError(null);
            }}
            className="press shrink-0 rounded-md px-2 py-1 text-xs font-medium text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900 disabled:opacity-40"
          >
            Cancelar
          </button>
        ) : (
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={ignore}
              className="press rounded-md px-2.5 py-1 text-xs font-medium text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-900"
            >
              Ignorar
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(true);
              }}
              className="press rounded-md border border-neutral-200 bg-white px-2.5 py-1 text-xs font-medium text-neutral-900 transition-colors hover:border-neutral-300 hover:bg-neutral-50"
            >
              Unir
            </button>
          </div>
        )}
      </div>

      {open ? (
        <div className="space-y-3 border-t border-neutral-100 px-3.5 py-3">
          {group.diffs.map((diff) => (
            <SelectableDiffField
              key={diff.field}
              diff={diff}
              value={values[diff.field] ?? ''}
              statusByVehicle={statusByVehicle}
              onChange={(next) => {
                setValues((prev) => ({ ...prev, [diff.field]: next }));
              }}
            />
          ))}
          {error === null ? null : (
            <p role="alert" className="text-xs text-red-700">
              {error}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 pt-2.5">
            <p className="text-xs text-neutral-500">
              Las pólizas de ambos registros quedarán en un solo auto.
            </p>
            <button
              type="button"
              disabled={pending}
              onClick={merge}
              className="press inline-flex items-center gap-1.5 rounded-md bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-neutral-800 disabled:opacity-40"
            >
              <CheckIcon />
              {pending ? 'Uniendo…' : 'Confirmar unión'}
            </button>
          </div>
        </div>
      ) : (
        <StaticComparison diffs={group.diffs} statusByVehicle={statusByVehicle} />
      )}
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
    <div className="space-y-2.5">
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
