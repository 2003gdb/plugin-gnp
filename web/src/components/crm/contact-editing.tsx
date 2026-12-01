'use client';
import { createContext, use, useEffect, useRef, useState } from 'react';
import type { JSX, ReactNode } from 'react';
import { updateContactField } from '@/app/actions/crm';
import type { ClientDetail } from '@/lib/crm/clients-data';
import type { ClientField } from '@/lib/crm/field';
import { createContactEditor } from './contact-editor';

type Result = { ok: true } | { ok: false; error: string };
interface Editing {
  readonly disabled: boolean;
  save(field: ClientField, value: unknown, patch: Partial<ClientDetail>): Promise<Result>;
}
const EditingContext = createContext<Editing | null>(null);

export function ContactEditing({
  detail,
  onChange,
  onReload,
  children,
}: {
  detail: ClientDetail;
  onChange: (patch: Partial<ClientDetail>) => void;
  onReload: () => void;
  children: ReactNode;
}): JSX.Element {
  const [blocked, setBlocked] = useState(false);
  const [pending, setPending] = useState(0);
  const changed = useRef(onChange);
  useEffect(() => {
    changed.current = onChange;
  }, [onChange]);
  const [editor] = useState(() =>
    createContactEditor(detail.updated_at, (input) => updateContactField(detail.id, input)),
  );
  const disabled = !detail.canEditCommercial || blocked;
  async function save(
    field: ClientField,
    value: unknown,
    patch: Partial<ClientDetail>,
  ): Promise<Result> {
    if (disabled)
      return { ok: false, error: 'La edición no está disponible. Actualiza el contacto.' };
    setPending((count) => count + 1);
    const result = await editor.save({ field, value });
    setPending((count) => count - 1);
    if (result.ok) changed.current({ ...patch, updated_at: result.updatedAt });
    else if (result.code !== 'invalid') setBlocked(true);
    return result;
  }
  return (
    <EditingContext value={{ disabled, save }}>
      {blocked ? (
        <p role="alert" className="mb-3 text-sm text-amber-800">
          No se confirmó el guardado. Conserva tu borrador; al actualizar se cargarán los valores
          del servidor.
        </p>
      ) : null}
      <button
        type="button"
        className="mb-4 text-sm underline"
        disabled={pending > 0}
        onClick={onReload}
      >
        Actualizar datos del contacto
      </button>
      {children}
    </EditingContext>
  );
}
export function useContactEditing(): Editing {
  const context = use(EditingContext);
  if (context === null) throw new Error('Contact editing requires its panel context.');
  return context;
}
