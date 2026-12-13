'use client';

// The client's free notes, autosaved while typing.
import { useState, type JSX } from 'react';
import type { PersonView } from '@/lib/crm/portfolio-types';
import { useContactEditing, type RowTarget } from './contact-editing';
import { PropRow } from './controls/field';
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
    <PropRow stacked label="Notas">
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
    </PropRow>
  );
}
