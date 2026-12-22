'use client';

import { useCallback, useMemo, useState } from 'react';
import { checkedAddress } from '@/lib/crm/postal/catalog';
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
  type Target,
} from './draft';
import { votedDocument } from './read-document';
import type { Slot } from './use-document-reader';

export interface ClientDraft {
  readonly state: DraftState;
  readonly edit: (target: Target, field: string, value: string) => void;
  readonly setPhone: (part: 'countryCode' | 'number', value: string) => void;
  readonly addPolicy: () => void;
  readonly setExisting: (id: string | undefined, portfolio?: Portfolio) => void;
  readonly selectVehicle: (index: number, id: string) => void;
  readonly readDocument: (slot: Slot, texts: readonly string[]) => number;
  readonly restore: (inputs: Omit<DraftInputs, 'portfolio'>, portfolio?: Portfolio) => void;
  readonly reset: (portfolio?: Portfolio) => void;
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
  const readDocument = useCallback((slot: Slot, texts: readonly string[]) => {
    const data = votedDocument(slot, texts);
    setState((current) => withDocument(current, slot, data));
    // The address is checked against the postal catalog once its file loads, unless the document was
    // replaced meanwhile.
    void checkedAddress(data?.person).then((person) => {
      if (data === undefined || person === undefined) return;
      setState((current) =>
        current.documents[slot] === data
          ? withDocument(current, slot, { ...data, person })
          : current,
      );
    });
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
