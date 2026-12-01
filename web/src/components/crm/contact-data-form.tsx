// Legacy data is displayed read-only. Engine case corrections use capture_field, never contacts.data.
import type { JSX } from 'react';
import type { ContactData } from '@/types';
import { DATA_FIELDS } from './format';

interface Props {
  name: string;
  data: ContactData;
}

export function ContactDataForm({ data }: Props): JSX.Element {
  const known = new Set(DATA_FIELDS.map((f) => f.key));
  const fields = [
    ...DATA_FIELDS,
    ...Object.keys(data)
      .filter((key) => !known.has(key) && !key.startsWith('_')) // "_" keys are bot internals
      .map((key) => ({ key, label: key, inputMode: undefined })),
  ];
  const valueOf = (key: string): string => data[key] ?? '';

  return (
    <dl className="space-y-3">
      {fields.map((f) => (
        <div key={f.key}>
          <dt className="text-sm text-neutral-500">{f.label}</dt>
          <dd className="whitespace-pre-wrap break-words">
            {valueOf(f.key) === '' ? 'Sin dato' : valueOf(f.key)}
          </dd>
        </div>
      ))}
    </dl>
  );
}
