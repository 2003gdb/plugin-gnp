'use client';

// Perfil → Familia, the fast ways in: likely relatives already in César's portfolio (one click links them
// or rules them out for good), and "+ Esposa(o) / + Hijo(a) / + Otro" with a name box that also finds
// existing clients.
import { useEffect, useState, useTransition } from 'react';
import type { JSX } from 'react';
import {
  addRecordAction,
  searchPeopleAction,
  type ActionResult,
} from '@/app/(app)/clientes/portfolio-actions';
import {
  dismissFamilyAction,
  familySuggestionsAction,
  linkFamilyAction,
  type Suggestion,
} from '@/app/(app)/clientes/profile-actions';
import { RELATIONSHIPS } from '@/lib/crm/portfolio-fields';
import { Button } from './controls/button';
import { ControlBox } from './controls/field';
import { TextInput } from './controls/text-input';
import { CheckIcon, CloseIcon, IconButton, PlusIcon } from './icons';

export interface FamilyProps {
  readonly personId: string;
  readonly viewAs?: string | undefined;
  readonly onDone: () => void;
}

const CHIP =
  'press rounded-full bg-neutral-100 px-2.5 py-0.5 text-[13px] text-neutral-700 hover:bg-neutral-200';

const agentOf = (viewAs: string | undefined): { agentId?: string } =>
  viewAs === undefined ? {} : { agentId: viewAs };

/** Runs a change, shows its error or reloads the card. */
function useRun(onDone: () => void) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const run = (action: () => Promise<ActionResult>, after?: () => void): void => {
    start(async () => {
      const res = await action();
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setError(undefined);
      if (after === undefined) onDone();
      else after();
    });
  };
  return { pending, error, run };
}

function SuggestionRow(props: {
  suggestion: Suggestion;
  pending: boolean;
  onLink: (relationship: string) => void;
  onNo: () => void;
}): JSX.Element {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="mr-1 font-medium">{props.suggestion.name}</span>
      <span className="mr-2 text-xs text-neutral-500">{props.suggestion.reason}</span>
      {RELATIONSHIPS.map(([value, label]) => (
        <button
          key={value}
          type="button"
          disabled={props.pending}
          className={CHIP}
          onClick={() => {
            props.onLink(value);
          }}
        >
          {label}
        </button>
      ))}
      <button type="button" disabled={props.pending} className={CHIP} onClick={props.onNo}>
        No
      </button>
    </div>
  );
}

export function FamilySuggestions(props: FamilyProps): JSX.Element | null {
  const [list, setList] = useState<Suggestion[]>([]);
  const { pending, error, run } = useRun(props.onDone);
  const agent = agentOf(props.viewAs);
  useEffect(() => {
    let live = true;
    void familySuggestionsAction({ contactId: props.personId, ...agentOf(props.viewAs) }).then(
      (found) => {
        if (live) setList(found);
      },
    );
    return () => {
      live = false;
    };
  }, [props.personId, props.viewAs]);
  if (list.length === 0) return null;
  return (
    <div className="space-y-1.5 rounded-lg bg-neutral-50 px-3 py-2 text-sm">
      <p className="text-neutral-500">¿Son familia?</p>
      {list.map((s) => (
        <SuggestionRow
          key={s.id}
          suggestion={s}
          pending={pending}
          onLink={(relationship) => {
            run(() =>
              linkFamilyAction({
                contactId: props.personId,
                otherId: s.id,
                relationship,
                ...agent,
              }),
            );
          }}
          onNo={() => {
            run(
              () => dismissFamilyAction({ contactId: props.personId, otherId: s.id, ...agent }),
              () => {
                setList((l) => l.filter((x) => x.id !== s.id));
              },
            );
          }}
        />
      ))}
      {error === undefined ? null : <p className="text-red-700">{error}</p>}
    </div>
  );
}

/** Existing clients whose name matches what César types: one click links them. */
function FoundChips(props: {
  found: { id: string; name: string }[];
  pending: boolean;
  onPick: (id: string) => void;
}): JSX.Element | null {
  if (props.found.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {props.found.map((f) => (
        <button
          key={f.id}
          type="button"
          disabled={props.pending}
          className={CHIP}
          onClick={() => {
            props.onPick(f.id);
          }}
        >
          ↳ {f.name}
        </button>
      ))}
    </div>
  );
}

function NameBox(props: FamilyProps & { relationship: string; onClose: () => void }): JSX.Element {
  const [name, setName] = useState('');
  const [found, setFound] = useState<{ id: string; name: string }[]>([]);
  const { pending, error, run } = useRun(props.onDone);
  const agent = agentOf(props.viewAs);
  const create = (): void => {
    if (name.trim().length < 2) return;
    run(() =>
      addRecordAction({
        kind: 'person',
        fields: { name, relationship: props.relationship, direct_contact: 'false' },
        contactId: props.personId,
        ...agent,
      }),
    );
  };
  return (
    <div className="space-y-2 rounded-lg border border-neutral-200/80 p-2">
      <div className="flex items-center gap-1">
        <div className="min-w-0 flex-1">
          <ControlBox>
            <TextInput
              autoFocus
              label="Nombre"
              placeholder="Nombre"
              maxLength={80}
              value={name}
              onChange={(next) => {
                setName(next);
                void searchPeopleAction({ q: next, ...agent }).then(setFound);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') create();
                if (e.key === 'Escape') props.onClose();
              }}
            />
          </ControlBox>
        </div>
        <IconButton label="Agregar" disabled={pending} onClick={create}>
          <CheckIcon />
        </IconButton>
        <IconButton label="Cancelar" onClick={props.onClose}>
          <CloseIcon />
        </IconButton>
      </div>
      <FoundChips
        found={found.filter((f) => f.id !== props.personId)}
        pending={pending}
        onPick={(otherId) => {
          run(() =>
            linkFamilyAction({
              contactId: props.personId,
              otherId,
              relationship: props.relationship,
              ...agent,
            }),
          );
        }}
      />
      {error === undefined ? null : <p className="text-sm text-red-700">{error}</p>}
    </div>
  );
}

export function AddRelative(props: FamilyProps): JSX.Element {
  const [adding, setAdding] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1">
        {RELATIONSHIPS.map(([value, label]) => (
          <Button
            key={value}
            variant="ghost"
            icon={<PlusIcon />}
            onClick={() => {
              setAdding(value);
            }}
          >
            {label}
          </Button>
        ))}
      </div>
      {adding === null ? null : (
        <NameBox
          key={adding}
          {...props}
          relationship={adding}
          onClose={() => {
            setAdding(null);
          }}
        />
      )}
    </div>
  );
}
