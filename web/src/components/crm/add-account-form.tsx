'use client';

// Name and email of the person who gets an account in this portfolio.
import { useState, type JSX, type SubmitEvent } from 'react';
import { Button } from './controls/button';
import { PropRow } from './controls/field';
import { TextInput } from './controls/text-input';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AddAccountForm({
  taken,
  onCreate,
  onCancel,
}: {
  taken: (email: string) => boolean;
  /** Creates the account; resolves to an error to show, or null when it worked. */
  onCreate: (name: string, email: string) => Promise<string | null>;
  onCancel: () => void;
}): JSX.Element {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: SubmitEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const problem =
      name.trim() === ''
        ? 'Escribe su nombre.'
        : !EMAIL.test(cleanEmail)
          ? 'Revisa el correo.'
          : taken(cleanEmail)
            ? 'Ese correo ya tiene acceso.'
            : null;
    setError(problem);
    if (problem !== null) return;
    setSaving(true);
    try {
      setError(await onCreate(name.trim(), cleanEmail));
    } catch {
      setError('No se pudo crear la cuenta. Revisa tu conexión e intenta de nuevo.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={(event) => {
        void submit(event);
      }}
      className="space-y-3 px-4 py-3"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <PropRow label="Nombre" stacked>
          <TextInput
            label="Nombre"
            value={name}
            onChange={setName}
            placeholder="Ana López"
            disabled={saving}
            autoFocus
          />
        </PropRow>
        <PropRow label="Correo" stacked>
          <TextInput
            label="Correo"
            value={email}
            onChange={setEmail}
            placeholder="ana@correo.com"
            disabled={saving}
          />
        </PropRow>
      </div>
      {error === null ? null : (
        <p role="alert" className="text-[13px] text-red-600">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel} disabled={saving}>
          Cancelar
        </Button>
        <Button variant="primary" type="submit" disabled={saving}>
          {saving ? 'Creando…' : 'Crear cuenta'}
        </Button>
      </div>
    </form>
  );
}
