'use client';

import { useState, type JSX } from 'react';
import { confirmContactNameAction } from '@/app/(app)/clientes/portfolio-actions';
import type { ClientDetail } from '@/lib/crm/clients-data';
import { suggestNameParts } from '@/lib/crm/name-suggestion';
import { useContactEditing } from './contact-editing';

const labels = ['Nombre(s)', 'Apellido paterno', 'Apellido materno'] as const;

export function NameReview({ detail }: { detail: ClientDetail }): JSX.Element {
  const { reload } = useContactEditing();
  const [parts, setParts] = useState(() => suggestNameParts(detail.name));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function confirm(): Promise<void> {
    setSaving(true);
    setError('');
    try {
      const result = await confirmContactNameAction({
        id: detail.id,
        expectedUpdatedAt: detail.updated_at,
        parts,
      });
      if (result.ok) reload();
      else setError(result.error);
    } catch {
      setError('No se pudo guardar. Intenta de nuevo.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void confirm();
      }}
      className="space-y-3"
    >
      {labels.map((label, index) => (
        <label key={label} className="block space-y-1 text-sm">
          <span>{label}</span>
          <input
            className="block w-full rounded-md border border-neutral-300 px-2 py-1"
            value={parts[index]}
            maxLength={80}
            required={index === 0}
            disabled={saving}
            onChange={(event) => {
              const value = event.target.value;
              setParts((previous) => {
                const updated: typeof previous = [...previous];
                updated[index] = value;
                return updated;
              });
            }}
          />
        </label>
      ))}
      {error === '' ? null : (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={saving}
        className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm font-medium disabled:opacity-50"
      >
        {saving ? 'Guardando…' : 'Confirmar nombre'}
      </button>
    </form>
  );
}
