'use client';

// The draft's state for the dialog: typed edits, plus the INE and policy readings merged in.
import { useState } from 'react';
import { readIne } from '@/lib/crm/document-extraction/ine';
import { readPolicy } from '@/lib/crm/document-extraction/policy';
import {
  addPolicy,
  edit,
  initialDraft,
  withPerson,
  withPolicy,
  type DraftState,
  type Target,
} from './draft';

export interface ClientDraft {
  readonly state: DraftState;
  readonly edit: (target: Target, field: string, value: string) => void;
  readonly setPhone: (part: 'countryCode' | 'number', value: string) => void;
  readonly addPolicy: () => void;
  readonly setExisting: (id: string | undefined) => void;
  /** Reads the INE text into the draft; returns how many fields the document gave. */
  readonly readIne: (text: string) => number;
  /** Reads the policy text into the first policy; returns how many fields the document gave. */
  readonly readPolicy: (text: string) => number;
}

export function useClientDraft(): ClientDraft {
  const [state, setState] = useState(initialDraft);
  return {
    state,
    edit: (target, field, value) => {
      setState((current) => edit(current, { target, field }, value));
    },
    setPhone: (part, value) => {
      setState((current) => ({
        ...current,
        draft: { ...current.draft, phone: { ...current.draft.phone, [part]: value } },
      }));
    },
    addPolicy: () => {
      setState(addPolicy);
    },
    setExisting: (id) => {
      setState((current) => {
        const { person, phone, policies } = current.draft;
        const draft = { person, phone, policies };
        return {
          ...current,
          draft: id === undefined ? draft : { ...draft, existingContactId: id },
        };
      });
    },
    readIne: (text) => {
      const reads = readIne(text, new Date());
      setState((current) => withPerson(current, reads));
      return Object.keys(reads).length;
    },
    readPolicy: (text) => {
      const read = readPolicy(text);
      setState((current) => withPolicy(current, read));
      return Object.keys(read.policy).length + Object.keys(read.vehicle).length;
    },
  };
}
