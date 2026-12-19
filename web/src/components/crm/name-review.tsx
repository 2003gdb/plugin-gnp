'use client';

import { useState, type JSX } from 'react';
import { confirmContactNameAction } from '@/app/(app)/clientes/portfolio-actions';
import type { ClientDetail } from '@/lib/crm/client-types';
import { splitFullName } from '@/lib/crm/name-split';
import { suggestNameParts } from '@/lib/crm/name-suggestion';
import { useContactEditing } from './contact-editing';
import { Button } from './controls/button';
import { PropRow } from './controls/field';
import { TextInput } from './controls/text-input';

const labels = ['Nombre(s)', 'Apellido paterno', 'Apellido materno'] as const;

export function NameReview({ detail }: { detail: ClientDetail }): JSX.Element {
  const { reload } = useContactEditing();
  const [parts, setParts] = useState((): [string, string, string] => [
    ...(splitFullName(detail.name) ?? suggestNameParts(detail.name)),
  ]);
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
        <PropRow key={label} label={label} stacked>
          <TextInput
            label={label}
            placeholder="—"
            value={parts[index] ?? ''}
            maxLength={80}
            required={index === 0}
            disabled={saving}
            onChange={(value) => {
              setParts((previous) => {
                const updated: typeof previous = [...previous];
                updated[index] = value;
                return updated;
              });
            }}
          />
        </PropRow>
      ))}
      {error === '' ? null : (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <Button type="submit" variant="primary" disabled={saving}>
        {saving ? 'Guardando…' : 'Confirmar nombre'}
      </Button>
    </form>
  );
}
