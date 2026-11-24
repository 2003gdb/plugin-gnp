'use client';

// Client type, insurance lines, next contact and policy, on the client's page.
import type { JSX, SubmitEvent } from 'react';
import { updateContactPolicy } from '@/app/actions/policy';
import { Button, ErrorText, Field } from '@/components/ui';
import { CLIENT_TYPES, LINES } from '@/types';
import type { Contact } from '@/types';
import { useAction } from './use-action';

export type PolicyValues = Pick<
  Contact,
  'client_type' | 'lines' | 'next_contact_on' | 'policy_number' | 'policy_start_on' | 'coverage'
>;

const INPUT =
  'w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-base outline-none focus:border-neutral-900';

function text(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === 'string' ? value : '';
}

export function PolicyForm({
  contactId,
  values,
}: {
  contactId: string;
  values: PolicyValues;
}): JSX.Element {
  const { run, pending, error, done } = useAction();

  function onSubmit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    run(() =>
      updateContactPolicy(contactId, {
        clientType: text(form, 'clientType'),
        lines: form.getAll('lines').filter((v) => typeof v === 'string'),
        nextContactOn: text(form, 'nextContactOn'),
        policyNumber: text(form, 'policyNumber'),
        policyStartOn: text(form, 'policyStartOn'),
        coverage: text(form, 'coverage'),
      }),
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <label className="block space-y-1">
        <span className="text-sm text-neutral-600">Tipo de cliente</span>
        <select name="clientType" defaultValue={values.client_type} className={INPUT}>
          {CLIENT_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </label>

      <fieldset className="space-y-2">
        <legend className="text-sm text-neutral-600">Ramo</legend>
        <div className="flex flex-wrap gap-2">
          {LINES.map((line) => (
            <label
              key={line.value}
              className="flex cursor-pointer items-center gap-2 rounded-full border border-neutral-300 px-3 py-1.5 text-sm has-[:checked]:border-neutral-900 has-[:checked]:bg-neutral-900 has-[:checked]:text-white has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-neutral-400"
            >
              <input
                type="checkbox"
                name="lines"
                value={line.value}
                defaultChecked={values.lines.includes(line.value)}
                className="sr-only"
              />
              {line.label}
            </label>
          ))}
        </div>
      </fieldset>

      <Field
        label="Próximo contacto"
        name="nextContactOn"
        type="date"
        defaultValue={values.next_contact_on ?? ''}
      />
      <Field
        label="Número de póliza"
        name="policyNumber"
        autoComplete="off"
        maxLength={60}
        defaultValue={values.policy_number ?? ''}
      />
      <Field
        label="Fecha de inicio"
        name="policyStartOn"
        type="date"
        defaultValue={values.policy_start_on ?? ''}
      />
      <label className="block space-y-1">
        <span className="text-sm text-neutral-600">Coberturas o necesidades</span>
        <textarea
          name="coverage"
          rows={3}
          maxLength={500}
          defaultValue={values.coverage ?? ''}
          className={INPUT}
        />
      </label>

      <ErrorText>{error}</ErrorText>
      {done && !pending ? <p className="text-sm text-green-700">Guardado</p> : null}
      <Button type="submit" disabled={pending}>
        {pending ? 'Guardando...' : 'Guardar'}
      </Button>
    </form>
  );
}
