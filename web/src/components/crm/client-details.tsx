'use client';
import type { JSX } from 'react';
import type { ClientDetail } from '@/lib/crm/clients-data';
import { CLIENT_TYPES, LINES } from '@/types';
import type { ClientType, Line } from '@/types';
import { useContactEditing } from './contact-editing';
import { HistoricalDetails } from './historical-details';
import { ChipsProp, DateProp, PropSection, SelectProp, TextProp } from './props';

export function ClientDetails({ detail }: { detail: ClientDetail }): JSX.Element {
  const editing = useContactEditing();
  return (
    <div className="space-y-6">
      <PropSection title="Relación comercial">
        <p className="pb-2 text-xs text-neutral-500">
          Estos datos organizan tu agenda; no modifican a las personas ni los hechos de un
          expediente.
        </p>
        <TextProp
          label="Nombre en la agenda"
          value={detail.name}
          maxLength={80}
          disabled={editing.disabled}
          commit={(value) => editing.save('name', value, { name: value.trim() })}
        />
        <SelectProp
          label="Relación"
          value={detail.client_type}
          options={CLIENT_TYPES}
          disabled={editing.disabled}
          commit={(value: ClientType) => editing.save('clientType', value, { client_type: value })}
        />
        <ChipsProp
          label="Ramos de interés"
          value={detail.lines}
          options={LINES}
          disabled={editing.disabled}
          commit={(value: Line[]) => editing.save('lines', value, { lines: value })}
        />
        <DateProp
          label="Próximo contacto"
          value={detail.next_contact_on}
          disabled={editing.disabled}
          commit={(value) =>
            editing.save('nextContactOn', value, { next_contact_on: value === '' ? null : value })
          }
        />
        <p className="pt-1 text-xs text-neutral-500">
          La fecha es un recordatorio de agenda; no programa mensajes automáticos.
        </p>
      </PropSection>
      <HistoricalDetails detail={detail} />
    </div>
  );
}

export function DetailsSkeleton(): JSX.Element {
  return (
    <div aria-busy="true" aria-label="Cargando contacto" className="space-y-3">
      {[0, 1, 2, 3].map((n) => (
        <div key={n} className="h-4 animate-pulse rounded bg-neutral-100" />
      ))}
    </div>
  );
}
