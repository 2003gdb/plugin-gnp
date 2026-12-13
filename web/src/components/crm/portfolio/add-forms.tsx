'use client';

// "+ Carro": a short form that adds a car to this person on ✓. A policy is added from a photo or by
// hand in the same dialog as a new client (see add-policy.tsx).
import { useState, useTransition } from 'react';
import type { JSX } from 'react';
import { addRecordAction } from '@/app/(app)/clientes/portfolio-actions';
import { fieldDef } from '@/lib/crm/portfolio-fields';
import type { Portfolio } from '@/lib/crm/portfolio-types';
import { Button } from '../controls/button';
import { FieldControl, settledText } from '../controls/field-control';
import { FIELD_GRID } from '../controls/form-section';
import { CheckIcon, CloseIcon, IconButton, PlusIcon } from '../icons';

const CAR = ['brand', 'description', 'model_year', 'vin', 'plates', 'vehicle_type', 'origin'];

function AddCarForm(props: {
  contactId: string;
  agentId?: string | undefined;
  onClose: () => void;
  onDone: () => void;
}): JSX.Element {
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const set = (field: string, value: string): void => {
    setValues((prev) => ({ ...prev, [field]: value }));
  };
  const save = (): void => {
    start(async () => {
      const res = await addRecordAction({
        kind: 'vehicle',
        fields: values,
        contactId: props.contactId,
        ...(props.agentId === undefined ? {} : { agentId: props.agentId }),
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setValues({});
      props.onDone();
    });
  };
  return (
    <div className="space-y-3 rounded-lg border border-neutral-200/80 p-3">
      <div className={FIELD_GRID}>
        {CAR.map((field) => {
          const def = fieldDef('vehicle', field);
          if (def === undefined) return null;
          const value = values[field] ?? '';
          return (
            <FieldControl
              key={field}
              def={def}
              value={value}
              stacked
              onChange={(next) => {
                set(field, next);
              }}
              onBlur={() => {
                set(field, settledText(def, value));
              }}
            />
          );
        })}
      </div>
      {error === undefined ? null : <p className="text-sm text-red-700">{error}</p>}
      <div className="flex justify-end gap-1">
        <IconButton label="Cancelar" onClick={props.onClose}>
          <CloseIcon />
        </IconButton>
        <Button variant="primary" disabled={pending} icon={<CheckIcon />} onClick={save}>
          Carro
        </Button>
      </div>
    </div>
  );
}

export function AddCar(props: {
  portfolio: Portfolio;
  agentId?: string | undefined;
  onDone: () => void;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-2">
      <div className="flex gap-1">
        <Button
          variant="ghost"
          icon={<PlusIcon />}
          onClick={() => {
            setOpen(true);
          }}
        >
          Carro
        </Button>
      </div>
      {open ? (
        <AddCarForm
          contactId={props.portfolio.person.id}
          agentId={props.agentId}
          onClose={() => {
            setOpen(false);
          }}
          onDone={() => {
            setOpen(false);
            props.onDone();
          }}
        />
      ) : null}
    </div>
  );
}
