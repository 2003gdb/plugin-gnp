'use client';

import { useCallback, useMemo, useState } from 'react';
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
  restoreDraft,
  selectExisting,
  selectVehicle,
  withDocument,
  type DraftInputs,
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
  readonly restore: (inputs: Omit<DraftInputs, 'portfolio'>, portfolio?: Portfolio) => void;
  readonly reset: (portfolio?: Portfolio) => void;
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
  const editField = useCallback((target: Target, field: string, value: string) => {
    setState((current) => edit(current, { target, field }, value));
  }, []);
  const setPhone = useCallback((part: 'countryCode' | 'number', value: string) => {
    setState((current) => changePhone(current, part, value));
  }, []);
  const addAnotherPolicy = useCallback(() => {
    setState(addPolicy);
  }, []);
  const setExisting = useCallback((id: string | undefined, existing?: Portfolio) => {
    setState((current) => selectExisting(current, id, existing));
  }, []);
  const selectCar = useCallback((index: number, id: string) => {
    setState((current) => selectVehicle(current, index, id));
  }, []);
  const readDocument = useCallback((slot: Slot, text: string) => {
    const data = text.trim() === '' ? undefined : extract(slot, text);
    setState((current) => withDocument(current, slot, data));
    return (
      Object.keys(data?.person ?? {}).length +
      Object.keys(data?.fields ?? {}).length +
      Object.keys(data?.vehicle ?? {}).length
    );
  }, []);
  const restore = useCallback(
    (inputs: Omit<DraftInputs, 'portfolio'>, restoredPortfolio?: Portfolio) => {
      setState(() => restoreDraft({ ...inputs, portfolio: restoredPortfolio }));
    },
    [],
  );
  const reset = useCallback((nextPortfolio?: Portfolio) => {
    setState(() => initialDraft(nextPortfolio));
  }, []);

  return useMemo(
    () => ({
      state,
      edit: editField,
      setPhone,
      addPolicy: addAnotherPolicy,
      setExisting,
      selectVehicle: selectCar,
      readDocument,
      restore,
      reset,
    }),
    [
      state,
      editField,
      setPhone,
      addAnotherPolicy,
      setExisting,
      selectCar,
      readDocument,
      restore,
      reset,
    ],
  );
}
