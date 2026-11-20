'use client';

// Editable name and the data the assistant collected. Empty fields are removed on save.
import type { JSX, SubmitEvent } from 'react';
import { updateContactData } from '@/app/actions/crm';
import { Button, ErrorText, Field } from '@/components/ui';
import type { ContactData } from '@/types';
import { DATA_FIELDS } from './format';
import { useAction } from './use-action';

interface Props {
  contactId: string;
  name: string;
  data: ContactData;
}

export function ContactDataForm({ contactId, name, data }: Props): JSX.Element {
  const { run, pending, error, done } = useAction();
  const known = new Set(DATA_FIELDS.map((f) => f.key));
  const fields = [
    ...DATA_FIELDS,
    ...Object.keys(data)
      .filter((key) => !known.has(key) && !key.startsWith('_')) // "_" keys are bot internals
      .map((key) => ({ key, label: key, inputMode: undefined })),
  ];
  const valueOf = (key: string): string => {
    if (key !== 'nombre') return data[key] ?? '';
    return name !== '' ? name : (data['nombre'] ?? '');
  };

  function onSubmit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const values: ContactData = {};
    for (const { key } of fields) {
      const value = form.get(key);
      values[key] = typeof value === 'string' ? value : '';
    }
    run(() => updateContactData(contactId, values));
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      {fields.map((f) => (
        <Field
          key={f.key}
          label={f.label}
          name={f.key}
          defaultValue={valueOf(f.key)}
          inputMode={f.inputMode}
          autoComplete="off"
          maxLength={200}
        />
      ))}
      <ErrorText>{error}</ErrorText>
      {done && !pending ? <p className="text-sm text-green-700">Guardado</p> : null}
      <Button type="submit" disabled={pending}>
        {pending ? 'Guardando...' : 'Guardar datos'}
      </Button>
    </form>
  );
}
