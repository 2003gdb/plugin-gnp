'use client';

import { useState } from 'react';
import { readAddressProof } from '@/lib/crm/document-extraction/address-proof';
import { readIne } from '@/lib/crm/document-extraction/ine';
import { readPolicy } from '@/lib/crm/document-extraction/policy';
import { readVehicleDocument } from '@/lib/crm/document-extraction/vehicle-document';
import type { Portfolio } from '@/lib/crm/portfolio-types';
import {
  addPolicy,
  changePhone,
  edit,
  initialDraft,
  selectExisting,
  selectVehicle,
  withDocument,
  type DraftState,
  type SourceData,
  type Target,
} from './draft';
import type { Slot } from './use-document-reader';

export interface ClientDraft {
  readonly state: DraftState;
  readonly edit: (target: Target, field: string, value: string) => void;
  readonly setPhone: (part: 'countryCode' | 'number', value: string) => void;
  readonly addPolicy: () => void;
  readonly setExisting: (id: string | undefined, portfolio?: Portfolio) => void;
  readonly selectVehicle: (index: number, id: string) => void;
  readonly readDocument: (slot: Slot, text: string) => number;
}

function extract(slot: Slot, text: string): SourceData {
  if (slot === 'ine') return { person: readIne(text, new Date()) };
  if (slot === 'domicilio') return { person: readAddressProof(text) };
  if (slot === 'poliza') {
    const read = readPolicy(text);
    return {
      fields: read.policy,
      vehicle: read.vehicle,
      ...(read.person === undefined ? {} : { person: read.person }),
    };
  }
  return { vehicle: readVehicleDocument(text) };
}

export function useClientDraft(portfolio?: Portfolio): ClientDraft {
  const [state, setState] = useState(() => initialDraft(portfolio));
  return {
    state,
    edit: (target, field, value) => {
      setState((current) => edit(current, { target, field }, value));
    },
    setPhone: (part, value) => {
      setState((current) => changePhone(current, part, value));
    },
    addPolicy: () => {
      setState(addPolicy);
    },
    setExisting: (id, existing) => {
      setState((current) => selectExisting(current, id, existing));
    },
    selectVehicle: (index, id) => {
      setState((current) => selectVehicle(current, index, id));
    },
    readDocument: (slot, text) => {
      const data = text.trim() === '' ? undefined : extract(slot, text);
      setState((current) => withDocument(current, slot, data));
      return (
        Object.keys(data?.person ?? {}).length +
        Object.keys(data?.fields ?? {}).length +
        Object.keys(data?.vehicle ?? {}).length
      );
    },
  };
}
