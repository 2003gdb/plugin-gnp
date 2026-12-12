'use client';

// Shared collapsible portfolio sections, autosaving field lists, and read-only key/value blocks
// reused across Perfil (Persona, Domicilio, Grupo, Autos) and Pólizas.
import { useState } from 'react';
import type { JSX, ReactNode } from 'react';
import { FIELDS, isMore, type Entity } from '@/lib/crm/portfolio-fields';
import { ChevronIcon, IconButton, MoreIcon } from '../icons';
import { FieldRow } from './edit-field';
export { vehicleLabel } from './vehicle-label';

export type PortfolioRow = Record<string, unknown> & { id: string; updated_at: string };

export function PortfolioSection(props: {
  icon: ReactNode;
  title: string;
  meta?: ReactNode;
  badge?: ReactNode;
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
        {props.badge === undefined ? null : <span className="shrink-0">{props.badge}</span>}
        <span className="text-neutral-300 transition-transform group-open:rotate-90">
          <ChevronIcon />
        </span>
      </summary>
      <div className="space-y-0.5 px-3 pb-3">{props.children}</div>
    </details>
  );
}

/** The fields of some sections of a row: all at once when `showAll`, else Excel ones + ⋯. */
export function PortfolioFields(props: {
  entity: Entity;
  sections: readonly string[];
  row: PortfolioRow;
  exclude?: readonly string[] | undefined;
  showAll?: boolean | undefined;
  more?: ReactNode;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  const target = { entity: props.entity, id: props.row.id, updatedAt: props.row.updated_at };
  const excluded = new Set(props.exclude ?? []);
  const defs = FIELDS.filter(
    (f) =>
      f.entity === props.entity && props.sections.includes(f.section) && !excluded.has(f.field),
  );
  const expanded = props.showAll === true || open;
  const shown = defs.filter((d) => expanded || !isMore(d));
  const hasMore = props.showAll !== true && (defs.some(isMore) || props.more !== undefined);
  return (
    <>
      {shown.map((def) => (
        <FieldRow key={def.field} def={def} value={props.row[def.field]} target={target} />
      ))}
      {expanded ? props.more : null}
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

export function PortfolioKeyValues({
  title,
  value,
}: {
  title: string;
  value: unknown;
}): JSX.Element | null {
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
