'use client';

// The client's free notes, autosaved while typing.
import { useState, type JSX } from 'react';
import type { PersonView } from '@/lib/crm/portfolio-types';
import { useContactEditing, type RowTarget } from './contact-editing';
import { TextInput } from './controls/text-input';
import { useAutosave } from './use-autosave';

export function ClientNotes({
  person,
  target,
}: {
  person: PersonView;
  target: RowTarget;
}): JSX.Element {
  const editing = useContactEditing();
  const [value, setValue] = useState(person.notes ?? '');
  const autosave = useAutosave((raw: string) => editing.saveRow(target, 'notes', raw));
  return (
    // The section is already titled Notas, so the box has no label of its own (owner, 2026-12-19).
    <div className="min-w-0 rounded-md bg-white ring-1 ring-inset ring-neutral-200">
      <TextInput
        multiline
        tall
        label="Notas"
        placeholder="—"
        value={value}
        maxLength={5000}
        disabled={editing.blocked}
        onChange={(next) => {
          setValue(next);
          autosave.schedule(next);
        }}
        onBlur={autosave.flush}
      />
    </div>
  );
}
