'use client';

// "¿A quién cubre?" in a Vida or Gastos médicos policy's details: the agent picks the covered person
// from the client and their family. The card's heading then shows that person's name.
import { useState, useTransition, type JSX } from 'react';
import { setPolicyInsuredAction } from '@/app/(app)/clientes/policy-insured-actions';
import { PropRow } from '../controls/field';
import { SelectInput, type SelectOption } from '../controls/select-input';

export interface InsuredOption {
  readonly id: string;
  readonly name: string;
}

const NOBODY = '';

export function PolicyInsuredPicker(props: {
  readonly policyId: string;
  readonly current: string | null;
  readonly people: readonly InsuredOption[];
  readonly agentId?: string | undefined;
  readonly onSaved: () => void;
}): JSX.Element {
  const [value, setValue] = useState<string>(props.current ?? NOBODY);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const options: SelectOption<string>[] = [
    { value: NOBODY, label: 'Sin elegir' },
    ...props.people.map((person) => ({ value: person.id, label: person.name })),
  ];

  function pick(next: string): void {
    const previous = value;
    setValue(next);
    setError(null);
    startTransition(async () => {
      const result = await setPolicyInsuredAction({
        policyId: props.policyId,
        contactId: next === NOBODY ? null : next,
        ...(props.agentId === undefined ? {} : { agentId: props.agentId }),
      });
      if (!result.ok) {
        setValue(previous);
        setError(result.error);
        return;
      }
      props.onSaved();
    });
  }

  return (
    <div className="min-w-0">
      <PropRow label="¿A quién cubre?" stacked>
        <SelectInput
          label="¿A quién cubre?"
          value={value}
          options={options}
          onChange={pick}
          disabled={pending}
        />
      </PropRow>
      {error === null ? null : (
        <p role="alert" className="mt-1 px-2 text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
