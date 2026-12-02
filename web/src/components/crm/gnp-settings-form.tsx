'use client';

// What the agent chooses in the GNP portal on every policy. New policies start with these values and
// each policy can change them.
import { useState, useTransition } from 'react';
import type { JSX } from 'react';
import {
  saveGnpSettingsAction,
  type GnpSettingsInput,
} from '@/app/(app)/clientes/portfolio-actions';

const FIELDS: readonly (readonly [
  keyof Omit<GnpSettingsInput, 'special_authorization'>,
  string,
])[] = [
  ['business_name', 'Nombre de negocio (ej. Fuerza Productora Regular Autos)'],
  ['payment_channel', 'Vía de pago'],
  ['discounts', 'Descuentos, separados por coma'],
  ['agent_cua', 'CUA'],
  ['agent_contract', 'Contrato'],
  ['agent_folio', 'Folio'],
  ['agent_da', 'D.A.'],
  ['distribution_pct', '% de distribución'],
  ['commission_cession_pct', '% de cesión de comisión'],
];

/** `agentId`: in an admin's "ver como", the agent whose settings are saved (the admin is recorded). */
export function GnpSettingsForm({
  initial,
  agentId,
}: {
  initial: GnpSettingsInput;
  agentId?: string | undefined;
}): JSX.Element {
  const [values, setValues] = useState<GnpSettingsInput>(initial);
  const [message, setMessage] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <form
      className="space-y-3 px-4 py-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await saveGnpSettingsAction(
            agentId === undefined ? values : { ...values, agentId },
          );
          setMessage(res.ok ? 'Guardado.' : res.error);
        });
      }}
    >
      {FIELDS.map(([key, label]) => (
        <label key={key} className="block text-[13px] text-neutral-500">
          {label}
          <input
            className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-900"
            value={values[key]}
            onChange={(e) => {
              setValues((v) => ({ ...v, [key]: e.target.value }));
            }}
          />
        </label>
      ))}
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={values.special_authorization}
          onChange={(e) => {
            setValues((v) => ({ ...v, special_authorization: e.target.checked }));
          }}
        />
        Pedir autorización especial
      </label>
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-neutral-900 px-4 py-2 text-sm text-white"
        >
          {pending ? 'Guardando…' : 'Guardar'}
        </button>
        {message === undefined ? null : <span className="text-sm text-neutral-600">{message}</span>}
      </div>
    </form>
  );
}
