'use client';

import { useRef, useState, type JSX } from 'react';
import type { PersonView } from '@/lib/crm/portfolio-types';
import type { Gender } from '@/lib/crm/gender/resolve';
import { useContactEditing } from './contact-editing';
import { GenderSelector } from './gender-selector';
import { useSave } from './save-status';

type Person = Pick<
  PersonView,
  'id' | 'updated_at' | 'gender' | 'first_names' | 'curp' | 'person_type'
>;

interface OptimisticGender {
  readonly personId: string;
  readonly seq: number;
  readonly value: Gender | null;
}

/** Uses the same revision-aware editor and save status as the rest of this contact. */
export function ContactGender({
  person,
  viewAs,
}: {
  person: Person;
  viewAs?: string | undefined;
}): JSX.Element | null {
  const editor = useContactEditing();
  const report = useSave();
  const latestSeq = useRef(0);
  const [optimistic, setOptimistic] = useState<OptimisticGender>();
  const [clearedId, setClearedId] = useState<string>();
  if (person.person_type === 'moral') return null;

  const value = optimistic?.personId === person.id ? optimistic.value : person.gender;

  const change = (next: Gender | null): void => {
    if (editor.disabled) return;
    const seq = ++latestSeq.current;
    const target = { entity: 'contact', id: person.id, updatedAt: person.updated_at } as const;
    setOptimistic({ personId: person.id, seq, value: next });
    setClearedId(next === null ? person.id : undefined);
    void report(async () => {
      const result = await editor.saveRow(target, 'gender', next ?? '');
      if (seq === latestSeq.current) {
        setOptimistic(undefined);
        if (!result.ok) setClearedId(undefined);
      }
      return result;
    });
  };

  return (
    <GenderSelector
      firstNames={person.first_names}
      curp={person.curp}
      value={value}
      suppressHint={clearedId === person.id}
      allowRemote={viewAs === undefined}
      disabled={editor.disabled}
      onChange={change}
    />
  );
}
