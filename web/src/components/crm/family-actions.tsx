'use client';

// Perfil → Familia, what can be done with one relative: add a policy in their name (the same dialog
// as "+ Póliza", opened on their card), make them the principal, or take them out of the family.
// Group changes ask "¿Seguro?" first.
import { useState, useTransition, type JSX } from 'react';
import { groupAction } from '@/app/(app)/clientes/portfolio-actions';
import { listPaths } from '@/lib/crm/list-query';
import type { Portfolio } from '@/lib/crm/portfolio-types';
import { createClientCache } from './client-cache';
import { Button } from './controls/button';
import { CheckIcon, CloseIcon, PlusIcon, StarIcon } from './icons';
import { NewClientDialog } from './new-client/new-client-dialog';

type Run = () => Promise<{ ok: boolean; error?: string }>;

interface Ask {
  readonly text: string;
  readonly run: Run;
}

export interface FamilyAction {
  readonly label: string;
  readonly kind: 'main' | 'remove';
  readonly ask: string;
  readonly op: 'make_main' | 'remove';
  /** Who the change is made on: the relative, or the client whose card is open. */
  readonly contactId: string;
}

/** "+ Póliza" for someone else: loads their card, then opens the policy dialog on it. */
function AddPolicyFor(props: {
  contactId: string;
  viewAs: string | undefined;
  onDone: () => void;
}): JSX.Element {
  const [portfolio, setPortfolio] = useState<Portfolio>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const open = async (): Promise<void> => {
    setError(undefined);
    setLoading(true);
    try {
      const api = listPaths(props.viewAs).api;
      const detail = await createClientCache(api, fetch, api).load(props.contactId);
      if (detail.portfolio === null) throw new Error('no portfolio');
      setPortfolio(detail.portfolio);
    } catch {
      setError('No se pudo abrir su ficha.');
    } finally {
      setLoading(false);
    }
  };
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        icon={<PlusIcon />}
        disabled={loading}
        onClick={() => {
          void open();
        }}
      >
        Póliza
      </Button>
      {error === undefined ? null : <span className="text-xs text-red-700">{error}</span>}
      {portfolio === undefined ? null : (
        <NewClientDialog
          viewAs={props.viewAs}
          portfolio={portfolio}
          policyOnly
          onClose={() => {
            setPortfolio(undefined);
          }}
          onCreated={() => {
            setPortfolio(undefined);
            props.onDone();
          }}
        />
      )}
    </>
  );
}

function Confirm(props: {
  ask: Ask;
  pending: boolean;
  onNo: () => void;
  onYes: () => void;
}): JSX.Element {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md bg-neutral-50 px-3 py-1.5 text-sm">
      <span className="min-w-0 flex-1">{props.ask.text}</span>
      <Button variant="secondary" size="sm" icon={<CloseIcon />} onClick={props.onNo}>
        No
      </Button>
      <Button
        variant="primary"
        size="sm"
        icon={<CheckIcon />}
        disabled={props.pending}
        onClick={props.onYes}
      >
        Sí
      </Button>
    </div>
  );
}

export function FamilyActions(props: {
  /** Whose name the "+ Póliza" policy goes in. */
  policyFor: string;
  actions: readonly FamilyAction[];
  viewAs: string | undefined;
  onDone: () => void;
}): JSX.Element {
  const [ask, setAsk] = useState<Ask | null>(null);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const agent = props.viewAs === undefined ? {} : { agentId: props.viewAs };
  const run = (action: Run): void => {
    start(async () => {
      const res = await action();
      setAsk(null);
      if (!res.ok) setError(res.error ?? 'No se pudo guardar.');
      else props.onDone();
    });
  };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1">
        <AddPolicyFor contactId={props.policyFor} viewAs={props.viewAs} onDone={props.onDone} />
        {props.actions.map((action) => (
          <Button
            key={action.kind}
            variant="ghost"
            size="sm"
            icon={action.kind === 'main' ? <StarIcon /> : <CloseIcon />}
            onClick={() => {
              setError(undefined);
              setAsk({
                text: action.ask,
                run: () => groupAction({ op: action.op, contactId: action.contactId, ...agent }),
              });
            }}
          >
            {action.label}
          </Button>
        ))}
      </div>
      {ask === null ? null : (
        <Confirm
          ask={ask}
          pending={pending}
          onNo={() => {
            setAsk(null);
          }}
          onYes={() => {
            run(ask.run);
          }}
        />
      )}
      {error === undefined ? null : <p className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
