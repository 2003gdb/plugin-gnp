'use client';

import type { JSX } from 'react';
import { GenderSelector } from '../gender-selector';
import type { DraftState } from './draft';
import type { OnEdit } from './review-fields';

function hasUncertainName(state: DraftState): boolean {
  if (state.review.has('person.first_names')) return true;
  return (
    state.alternatives['person.first_names'] !== undefined &&
    state.manual.person['first_names'] === undefined
  );
}

export function IntakeGender(props: {
  state: DraftState;
  onEdit: OnEdit;
  allowRemote?: boolean | undefined;
}): JSX.Element | null {
  const { state } = props;
  const saved = state.portfolio?.person;
  if (saved?.person_type === 'moral') return null;
  const chosen = state.manual.person['gender'];
  const ine = state.documents.ine?.person?.['gender'];
  const poliza = state.documents.poliza?.person?.['gender'];
  const docGender = ine ?? poliza;
  const firstNames = hasUncertainName(state)
    ? undefined
    : (state.draft.person['first_names'] ?? saved?.first_names);
  const documentConflict =
    docGender?.status === 'revisar' ||
    (ine !== undefined && poliza !== undefined && ine.value !== poliza.value) ||
    state.alternatives['person.curp'] !== undefined;
  return (
    <GenderSelector
      key={saved?.id ?? 'nuevo'}
      value={chosen ?? saved?.gender}
      firstNames={firstNames}
      curp={state.draft.person['curp'] ?? saved?.curp}
      documentGender={docGender?.value}
      documentConflict={documentConflict}
      allowRemote={props.allowRemote === true}
      suppressHint={chosen === ''}
      onChange={(value) => {
        props.onEdit({ group: 'person' }, 'gender', value ?? '');
      }}
    />
  );
}
