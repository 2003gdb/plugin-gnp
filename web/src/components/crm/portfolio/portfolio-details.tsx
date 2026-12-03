'use client';

// "Cotización": what César's Excel holds for this person, their group, cars and policies. Each value
// saves by itself; fields the Excel does not have wait behind ⋯.
import { useState } from 'react';
import type { JSX, ReactNode } from 'react';
import { FIELDS, fieldDef, isMore, type Entity } from '@/lib/crm/portfolio-fields';
import {
  orText,
  policyStatus,
  receiptText,
  type Portfolio,
  type PolicyView,
} from '@/lib/crm/portfolio-types';
import {
  CarIcon,
  ChevronIcon,
  ClockIcon,
  GroupIcon,
  HomeIcon,
  IconButton,
  MoreIcon,
  PolicyIcon,
  UserIcon,
} from '../icons';
import { AddForms } from './add-forms';
import { FieldRow } from './edit-field';
import { GroupActions } from './group-actions';

const STATUS_STYLE: Record<string, string> = {
  vigente: 'text-emerald-700',
  vencida: 'text-neutral-500',
  cancelada: 'text-red-700',
  'sin fecha': 'text-neutral-500',
};

const ROLE: Record<string, string> = {
  contratante: 'Contratante',
  conductor: 'Conductor',
  asegurado: 'Asegurado',
  beneficiario: 'Beneficiario',
};

const dateMx = (iso: string | null): string =>
  iso === null
    ? '—'
    : new Date(`${iso}T00:00:00Z`).toLocaleDateString('es-MX', {
        timeZone: 'UTC',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });

function Section(props: {
  icon: ReactNode;
  title: string;
  meta?: ReactNode;
  children: ReactNode;
}): JSX.Element {
  return (
    <details className="group rounded-lg border border-neutral-200/80">
      <summary className="flex cursor-pointer list-none items-center gap-2.5 px-3 py-2.5 text-sm [&::-webkit-details-marker]:hidden">
        <span className="text-neutral-400">{props.icon}</span>
        <span className="min-w-0 flex-1 truncate">
          <span className="font-medium">{props.title}</span>
          {props.meta === undefined ? null : (
            <span className="ml-2 text-neutral-500">{props.meta}</span>
          )}
        </span>
        <span className="text-neutral-300 transition-transform group-open:rotate-90">
          <ChevronIcon />
        </span>
      </summary>
      <div className="space-y-0.5 px-3 pb-3">{props.children}</div>
    </details>
  );
}

type Row = Record<string, unknown> & { id: string; updated_at: string };

/** The fields of some sections of a row: the Excel ones, and the rest after ⋯. */
function Fields(props: {
  entity: Entity;
  sections: string[];
  row: Row;
  more?: ReactNode;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  const target = { entity: props.entity, id: props.row.id, updatedAt: props.row.updated_at };
  const defs = FIELDS.filter(
    (f) => f.entity === props.entity && props.sections.includes(f.section),
  );
  const shown = defs.filter((d) => open || !isMore(d));
  const hasMore = defs.some(isMore) || props.more !== undefined;
  return (
    <>
      {shown.map((def) => (
        <FieldRow key={def.field} def={def} value={props.row[def.field]} target={target} />
      ))}
      {open ? props.more : null}
      {hasMore ? (
        <IconButton
          label={open ? 'Menos campos' : 'Más campos'}
          onClick={() => {
            setOpen(!open);
          }}
        >
          <MoreIcon />
        </IconButton>
      ) : null}
    </>
  );
}

function KeyValues({ title, value }: { title: string; value: unknown }): JSX.Element | null {
  if (typeof value !== 'object' || value === null) return null;
  const entries = Object.entries(value).filter(([k]) => !k.startsWith('_'));
  if (entries.length === 0) return null;
  return (
    <div className="pt-2">
      <p className="label-caps pb-1 font-medium text-neutral-400">{title}</p>
      <dl className="text-[13px]">
        {entries.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[112px_minmax(0,1fr)] gap-2 py-1">
            <dt className="text-neutral-500">{k}</dt>
            <dd className="break-words">{typeof v === 'string' ? v : JSON.stringify(v)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function PolicySection(props: { policy: PolicyView; carName: string | undefined }): JSX.Element {
  const p = props.policy;
  const status = policyStatus(p, new Date().toISOString().slice(0, 10));
  const maybeCancelled = !p.cancelled && (p.cancel_ot !== null || p.cancel_date !== null);
  const receipts = p.receipts instanceof Array ? p.receipts : [];
  const meta = (
    <>
      {orText(props.carName ?? '', 'sin carro')} · vence {dateMx(p.end_on)} ·{' '}
      <span className={STATUS_STYLE[status]}>{status}</span>
      {maybeCancelled ? <span className="text-amber-700"> · posible cancelación</span> : null}
    </>
  );
  return (
    <Section icon={<PolicyIcon />} title={`${p.insurer} ${p.policy_number ?? ''}`} meta={meta}>
      {p.people.length === 0 ? null : (
        <p className="pb-1 text-xs text-neutral-500">
          {p.people
            .map((x) => `${ROLE[x.role] ?? x.role}: ${orText(x.name, 'sin nombre')}`)
            .join(' · ')}
        </p>
      )}
      {p.review_notes.length > 0 ? (
        <ul className="mb-1 rounded-md bg-amber-50 px-3 py-1 text-xs text-amber-900">
          {p.review_notes.map((n) => (
            <li key={n}>⚠ {n}</li>
          ))}
        </ul>
      ) : null}
      <Fields
        entity="policy"
        sections={['Póliza', 'Pagos']}
        row={p}
        more={
          <>
            <KeyValues
              title="Recibos"
              value={Object.fromEntries(
                receipts.map((r, i) => [`Recibo ${String(i + 1)}`, receiptText(r)]),
              )}
            />
            <KeyValues title="Agente" value={p.agent_info} />
            <KeyValues title="Más datos del Excel" value={p.extra} />
          </>
        }
      />
    </Section>
  );
}

const ENTITIES: readonly Entity[] = ['contact', 'vehicle', 'policy'];

function changeLabel(entity: string, field: string): string {
  const e = ENTITIES.find((x) => x === entity);
  return (e === undefined ? undefined : fieldDef(e, field)?.label) ?? field;
}

function ChangeHistory({ changes }: { changes: Portfolio['changes'] }): JSX.Element {
  const text = (v: unknown): string =>
    v === null || v === undefined ? '—' : typeof v === 'string' ? v : JSON.stringify(v);
  return (
    <Section icon={<ClockIcon />} title="Historial" meta={String(changes.length)}>
      {changes.length === 0 ? (
        <p className="text-sm text-neutral-500">—</p>
      ) : (
        <ul className="text-xs">
          {changes.map((c, i) => (
            <li key={`${c.entity_id}-${c.field}-${String(i)}`} className="py-1">
              <span className="text-neutral-500">
                {new Date(c.changed_at).toLocaleString('es-MX')}
              </span>{' '}
              {c.field === '(alta)'
                ? 'alta'
                : `${changeLabel(c.entity, c.field)}: ${text(c.old_value)} → ${text(c.new_value)}`}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function GroupSection(props: {
  portfolio: Portfolio;
  agentId?: string | undefined;
  onDone: () => void;
}): JSX.Element {
  const { group } = props.portfolio;
  const meta =
    group.main !== null
      ? `de ${group.main.name}`
      : group.members.length > 0
        ? `${String(group.members.length + 1)} personas`
        : undefined;
  return (
    <Section icon={<GroupIcon />} title="Grupo" meta={meta}>
      <GroupActions {...props} />
    </Section>
  );
}

export function PortfolioDetails(props: {
  portfolio: Portfolio;
  agentId?: string | undefined;
  onDone: () => void;
}): JSX.Element {
  const { person, vehicles, policies, changes } = props.portfolio;
  const common = { agentId: props.agentId, onDone: props.onDone };
  const carName = new Map(
    vehicles.map((v) => [
      v.id,
      [v.brand, v.description, v.model_year, v.plates].filter((x) => x !== null).join(' '),
    ]),
  );
  const fullName = [person.first_names, person.last_name_1, person.last_name_2]
    .filter((x) => x !== null)
    .join(' ');
  return (
    <div className="space-y-2">
      <Section icon={<UserIcon />} title="Persona" meta={fullName}>
        <Fields
          entity="contact"
          sections={[
            'Persona',
            'Datos fiscales',
            ...(person.person_type === 'moral' ? ['Persona moral'] : []),
          ]}
          row={person}
        />
      </Section>
      <Section icon={<HomeIcon />} title="Domicilio" meta={person.postal_code ?? undefined}>
        <Fields entity="contact" sections={['Domicilio']} row={person} />
      </Section>
      <GroupSection portfolio={props.portfolio} {...common} />
      {vehicles.map((v) => (
        <Section
          key={v.id}
          icon={<CarIcon />}
          title={orText(carName.get(v.id) ?? '', 'Carro')}
          meta={v.insured ? undefined : 'ya no asegurado'}
        >
          <Fields entity="vehicle" sections={['Carro']} row={v} />
        </Section>
      ))}
      {policies.map((p) => (
        <PolicySection
          key={p.id}
          policy={p}
          carName={p.vehicle_id === null ? undefined : carName.get(p.vehicle_id)}
        />
      ))}
      <AddForms portfolio={props.portfolio} {...common} />
      <ChangeHistory changes={changes} />
    </div>
  );
}
