'use client';

// «Datos» tab of the client panel: client, vehicle and policy, all autosaved. Each saved edit is
// reported with `onChange` so the table row and the cached detail stay in step.
import type { JSX } from 'react';
import { updateContactData, updateContactField } from '@/app/actions/crm';
import type { ClientDetail } from '@/lib/crm/clients-data';
import type { ClientField } from '@/lib/crm/field';
import { CLIENT_TYPES, LINES, STAGES } from '@/types';
import type { ClientType, ContactData, Line, Stage } from '@/types';
import { toContactData } from './contact-data';
import { DATA_FIELDS } from './format';
import { ChipsProp, DateProp, PropRow, PropSection, SelectProp, TextProp } from './props';

type Result = { ok: true } | { ok: false; error: string };
type OnChange = (patch: Partial<ClientDetail>) => void;

// Where each field the assistant collects is shown.
const CLIENT_NOTES = ['codigo_postal'];
const VEHICLE_NOTES = ['marca', 'modelo', 'anio'];

export function ClientDetails({
  detail,
  onChange,
}: {
  detail: ClientDetail;
  onChange: OnChange;
}): JSX.Element {
  const id = detail.id;
  const data = toContactData(detail.data);

  /** Saves one column; on success reports `patch(value)`. */
  function field<V>(name: ClientField, patch: (value: V) => Partial<ClientDetail>) {
    return async (value: V): Promise<Result> => {
      const result = await updateContactField(id, { field: name, value });
      if (result.ok) onChange(patch(value));
      return result;
    };
  }
  const upper = (v: string): string | null => (v.trim() === '' ? null : v.replace(/\s+/g, '').toUpperCase());
  const text = (v: string): string | null => (v.trim() === '' ? null : v.trim());

  return (
    <div className="space-y-6">
      <PropSection title="Cliente">
        <SelectProp
          label="Tipo"
          value={detail.client_type}
          options={CLIENT_TYPES}
          commit={field<ClientType>('clientType', (v) => ({ client_type: v }))}
        />
        <SelectProp
          label="Etapa"
          value={detail.stage}
          options={STAGES}
          commit={field<Stage>('stage', (v) => ({ stage: v }))}
        />
        <ChipsProp
          label="Ramo"
          value={detail.lines}
          options={LINES}
          commit={field<Line[]>('lines', (v) => ({ lines: v }))}
        />
        <TextProp
          label="RFC"
          value={detail.rfc ?? ''}
          placeholder="12 o 13 caracteres"
          maxLength={15}
          commit={field<string>('rfc', (v) => ({ rfc: upper(v) }))}
        />
        <Notes keys={CLIENT_NOTES} data={data} id={id} />
        <PropRow label="Último contacto">
          <p className="px-2 py-1.5 text-[14px] text-neutral-900">
            {detail.lastContact ?? <span className="text-neutral-400">Sin contacto</span>}
          </p>
        </PropRow>
        <DateProp
          label="Próximo contacto"
          value={detail.next_contact_on}
          commit={field<string>('nextContactOn', (v) => ({ next_contact_on: v === '' ? null : v }))}
        />
      </PropSection>

      <PropSection title="Vehículo">
        <Notes keys={VEHICLE_NOTES} data={data} id={id} />
        <TextProp
          label="Número de serie"
          value={detail.vin ?? ''}
          placeholder="17 caracteres"
          maxLength={20}
          commit={field<string>('vin', (v) => ({ vin: upper(v) }))}
        />
        <TextProp
          label="Placas"
          value={detail.plates ?? ''}
          maxLength={12}
          commit={field<string>('plates', (v) => ({ plates: upper(v) }))}
        />
      </PropSection>

      <PropSection title="Póliza">
        <TextProp
          label="Número"
          value={detail.policy_number ?? ''}
          maxLength={60}
          commit={field<string>('policyNumber', (v) => ({ policy_number: text(v) }))}
        />
        <DateProp
          label="Inicio"
          value={detail.policy_start_on}
          commit={field<string>('policyStartOn', (v) => ({ policy_start_on: v === '' ? null : v }))}
        />
        <TextProp
          label="Coberturas"
          value={detail.coverage ?? ''}
          placeholder="Coberturas o necesidades"
          maxLength={500}
          multiline
          commit={field<string>('coverage', (v) => ({ coverage: text(v) }))}
        />
      </PropSection>

      <OtherNotes data={data} id={id} />
    </div>
  );
}

const LABELS = new Map(DATA_FIELDS.map((f) => [f.key, f]));

/** Fields the assistant collected, editable; saved into contacts.data. */
function Notes({ keys, data, id }: { keys: string[]; data: ContactData; id: string }): JSX.Element {
  return (
    <>
      {keys.map((key) => (
        <TextProp
          key={key}
          label={LABELS.get(key)?.label ?? key}
          value={data[key] ?? ''}
          inputMode={LABELS.get(key)?.inputMode}
          commit={(value) => updateContactData(id, { [key]: value })}
        />
      ))}
    </>
  );
}

/** Anything else the assistant noted that has no place above. */
function OtherNotes({ data, id }: { data: ContactData; id: string }): JSX.Element | null {
  const placed = new Set(['nombre', ...CLIENT_NOTES, ...VEHICLE_NOTES]);
  const keys = Object.keys(data).filter((k) => !placed.has(k) && !k.startsWith('_'));
  if (keys.length === 0) return null;
  return (
    <PropSection title="Otros datos del asistente">
      <Notes keys={keys} data={data} id={id} />
    </PropSection>
  );
}

/** Placeholder rows while the detail loads: the panel keeps its shape, nothing jumps. */
export function DetailsSkeleton(): JSX.Element {
  return (
    <div className="space-y-3 px-1 py-1" aria-busy="true" aria-label="Cargando">
      {[70, 55, 80, 45, 60, 50].map((w, i) => (
        <div key={i} className="grid grid-cols-[112px_1fr] items-center gap-2">
          <span className="h-3 w-16 animate-pulse rounded bg-neutral-100" />
          <span className="h-3 animate-pulse rounded bg-neutral-100" style={{ width: `${String(w)}%` }} />
        </div>
      ))}
    </div>
  );
}
