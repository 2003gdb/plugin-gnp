'use client';

// Shared collapsible portfolio sections, autosaving field lists, and read-only key/value blocks
// reused across Perfil (Persona, Domicilio, Grupo, Autos) and Pólizas.
import { useState } from 'react';
import type { JSX, ReactNode } from 'react';
import { FIELDS, isLong, isMore, type Entity } from '@/lib/crm/portfolio-fields';
import { FIELD_GRID } from '../controls/form-section';
import { ChevronIcon, IconButton, MoreIcon } from '../icons';
import { FieldRow } from './edit-field';
export { vehicleLabel } from './vehicle-label';

export type PortfolioRow = Record<string, unknown> & { id: string; updated_at: string };

export function PortfolioSection(props: {
  icon?: ReactNode;
  title: string;
  meta?: ReactNode;
  subtitle?: ReactNode;
  badge?: ReactNode;
  children: ReactNode;
}): JSX.Element {
  return (
    <details className="group rounded-lg border border-neutral-200/80 bg-white transition-colors">
      <summary className="flex cursor-pointer list-none items-center gap-2.5 px-3 py-2.5 text-sm hover:bg-neutral-50/70 [&::-webkit-details-marker]:hidden">
        {props.icon === undefined ? null : (
          <span className="shrink-0 text-neutral-500">{props.icon}</span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate">
            <span className="font-semibold text-neutral-900">{props.title}</span>
            {props.meta === undefined ? null : (
              <span className="ml-2 text-neutral-500">{props.meta}</span>
            )}
          </span>
          {props.subtitle === undefined ? null : (
            <span className="mt-0.5 block truncate text-xs text-neutral-500">{props.subtitle}</span>
          )}
        </span>
        {props.badge === undefined ? null : <span className="shrink-0">{props.badge}</span>}
        <span className="shrink-0 text-neutral-300 transition-transform duration-150 group-open:rotate-90">
          <ChevronIcon />
        </span>
      </summary>
      <div className="@container border-t border-neutral-100 px-3.5 pt-3 pb-4">
        {props.children}
      </div>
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
      <div className={FIELD_GRID}>
        {shown.map((def) => (
          <div key={def.field} className={`min-w-0 ${isLong(def) ? 'col-span-full' : ''}`}>
            <FieldRow def={def} value={props.row[def.field]} target={target} stacked />
          </div>
        ))}
        {expanded ? props.more : null}
      </div>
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
  title?: string;
  value: unknown;
}): JSX.Element | null {
  if (typeof value !== 'object' || value === null) return null;
  const entries = Object.entries(value).filter(
    ([k, v]) =>
      !k.startsWith('_') &&
      v !== null &&
      v !== undefined &&
      (typeof v !== 'string' || v.trim() !== ''),
  );
  if (entries.length === 0) return null;
  return (
    <div className="pt-2">
      {title === undefined ? null : (
        <p className="pb-1 text-xs font-semibold text-neutral-700">{title}</p>
      )}
      <dl className="text-[13px]">
        {entries.map(([k, v]) => (
          <div
            key={k}
            className="grid gap-x-4 gap-y-0.5 py-1 @min-[28rem]:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]"
          >
            <dt className="wrap-break-word text-neutral-600">{k}</dt>
            <dd className="break-words">{typeof v === 'string' ? v : JSON.stringify(v)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
