'use client';

// "Más información": everything GNP asks to quote and issue a policy, editable field by field behind a
// confirm window, plus the group, cars, policies, what each Excel row kept ("Más datos") and recent edits.
import type { JSX, ReactNode } from 'react';
import { FIELDS, type Entity } from '@/lib/crm/portfolio-fields';
import { orText, receiptText, type Portfolio } from '@/lib/crm/portfolio-types';
import { AddForms } from './add-forms';
import { EditableRow } from './edit-field';
import { GroupActions } from './group-actions';

const RFC_BASE = /^[A-ZÑ&]{3,4}\d{6}$/u;

/** Gaps worth a warning next to the field: what GNP needs that is missing or incomplete. */
const WARNINGS = new Map<string, (value: unknown) => string | null>([
  ['contact.rfc', (v) => (typeof v === 'string' && RFC_BASE.test(v) ? 'RFC sin homoclave' : null)],
  [
    'vehicle.vin',
    (v) => {
      if (v === null) return 'Falta la serie';
      return typeof v === 'string' && v.length < 17 ? 'Serie incompleta (menos de 17)' : null;
    },
  ],
  ['vehicle.plates', (v) => (v === null ? 'Faltan las placas' : null)],
]);

const warnFor = (entity: Entity, field: string, value: unknown): string | null =>
  WARNINGS.get(`${entity}.${field}`)?.(value) ?? null;

function Section(props: { title: string; children: ReactNode; open?: boolean }): JSX.Element {
  return (
    <details open={props.open} className="rounded-lg border border-neutral-200 px-3 py-2">
      <summary className="cursor-pointer text-sm font-medium">{props.title}</summary>
      <div className="mt-1">{props.children}</div>
    </details>
  );
}

function Rows(props: {
  entity: Entity;
  section: string;
  row: Record<string, unknown> & { id: string; updated_at: string };
  agentId?: string | undefined;
  onDone: () => void;
}): JSX.Element {
  const target = {
    entity: props.entity,
    id: props.row.id,
    updatedAt: props.row.updated_at,
    ...(props.agentId === undefined ? {} : { agentId: props.agentId }),
  };
  return (
    <>
      {FIELDS.filter((f) => f.entity === props.entity && f.section === props.section).map((def) => (
        <EditableRow
          key={def.field}
          def={def}
          value={props.row[def.field]}
          target={target}
          warn={warnFor(props.entity, def.field, props.row[def.field])}
          onDone={props.onDone}
        />
      ))}
    </>
  );
}

function KeyValues({ title, value }: { title: string; value: unknown }): JSX.Element | null {
  if (typeof value !== 'object' || value === null) return null;
  const entries = Object.entries(value).filter(([k]) => !k.startsWith('_'));
  if (entries.length === 0) return null;
  return (
    <div className="mt-2">
      <p className="text-xs font-medium text-neutral-500">{title}</p>
      <dl className="text-sm">
        {entries.map(([k, v]) => (
          <div key={k} className="flex gap-2 border-b border-neutral-50 py-1">
            <dt className="w-1/2 shrink-0 text-neutral-500">{k}</dt>
            <dd className="break-words">{typeof v === 'string' ? v : JSON.stringify(v)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

const ROLE: Record<string, string> = {
  contratante: 'Contratante',
  conductor: 'Conductor',
  asegurado: 'Asegurado',
  beneficiario: 'Beneficiario',
};

interface Common {
  agentId?: string | undefined;
  onDone: () => void;
}

function PersonSections(props: { person: Portfolio['person'] } & Common): JSX.Element {
  const { person, ...common } = props;
  return (
    <>
      <Section title="Persona" open>
        <Rows entity="contact" section="Persona" row={person} {...common} />
      </Section>
      <Section title="Domicilio">
        <Rows entity="contact" section="Domicilio" row={person} {...common} />
      </Section>
      <Section title="Datos fiscales">
        <Rows entity="contact" section="Datos fiscales" row={person} {...common} />
      </Section>
      {person.person_type === 'moral' ? (
        <Section title="Persona moral">
          <Rows entity="contact" section="Persona moral" row={person} {...common} />
        </Section>
      ) : null}
    </>
  );
}

function PolicySection(
  props: { policy: Portfolio['policies'][number]; carName: string | undefined } & Common,
): JSX.Element {
  const { policy: p, carName, ...common } = props;
  return (
    <Section title={`Póliza ${p.insurer} ${p.policy_number ?? 'sin número'}`}>
      <p className="text-xs text-neutral-500">
        Carro: {p.vehicle_id === null ? 'sin carro' : carName} ·{' '}
        {orText(
          p.people
            .map((x) => `${ROLE[x.role] ?? x.role}: ${x.name === '' ? 'sin nombre' : x.name}`)
            .join(' · '),
          'Sin contratante',
        )}
      </p>
      {p.review_notes.length > 0 ? (
        <ul className="mt-1 rounded-md bg-amber-50 px-3 py-1 text-xs text-amber-900">
          {p.review_notes.map((n) => (
            <li key={n}>⚠ {n}</li>
          ))}
        </ul>
      ) : null}
      <Rows entity="policy" section="Póliza" row={p} {...common} />
      <Rows entity="policy" section="Pagos" row={p} {...common} />
      <KeyValues
        title="Recibos"
        value={Object.fromEntries(
          p.receipts instanceof Array
            ? p.receipts.map((r, i) => [`Recibo ${String(i + 1)}`, receiptText(r)])
            : [],
        )}
      />
      <KeyValues title="Agente" value={p.agent_info} />
      <KeyValues title="Más datos (columnas del Excel)" value={p.extra} />
    </Section>
  );
}

function ChangeHistory({ changes }: { changes: Portfolio['changes'] }): JSX.Element {
  return (
    <Section title={`Historial de cambios (${String(changes.length)})`}>
      {changes.length === 0 ? (
        <p className="text-sm text-neutral-500">Sin cambios todavía.</p>
      ) : (
        <ul className="text-xs">
          {changes.map((c, i) => (
            <li
              key={`${c.entity_id}-${c.field}-${String(i)}`}
              className="border-b border-neutral-50 py-1"
            >
              {new Date(c.changed_at).toLocaleString('es-MX')} ·{' '}
              {c.field === '(alta)'
                ? 'alta'
                : `${c.field}: ${JSON.stringify(c.old_value)} → ${JSON.stringify(c.new_value)}`}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

export function PortfolioDetails(props: { portfolio: Portfolio } & Common): JSX.Element {
  const { person, vehicles, policies, changes } = props.portfolio;
  const common = { agentId: props.agentId, onDone: props.onDone };
  const carName = new Map(
    vehicles.map((v) => [
      v.id,
      [v.brand, v.description, v.model_year, v.plates].filter((x) => x !== null).join(' '),
    ]),
  );
  return (
    <div className="space-y-3">
      <PersonSections person={person} {...common} />
      <Section title="Grupo">
        <GroupActions portfolio={props.portfolio} {...common} />
      </Section>
      {vehicles.map((v) => (
        <Section
          key={v.id}
          title={`Carro · ${carName.get(v.id) ?? ''}${v.insured ? '' : ' · ya no asegurado'}`}
        >
          <Rows entity="vehicle" section="Carro" row={v} {...common} />
        </Section>
      ))}
      {policies.map((p) => (
        <PolicySection
          key={p.id}
          policy={p}
          carName={p.vehicle_id === null ? undefined : carName.get(p.vehicle_id)}
          {...common}
        />
      ))}
      <AddForms portfolio={props.portfolio} {...common} />
      <ChangeHistory changes={changes} />
    </div>
  );
}
