'use client';

// The person's group: who is in it, and the changes the owner and admins can make. Adding someone who is
// already a client is one click; making main, taking out or creating a new person asks "¿Seguro?" first.
import { useState, useTransition } from 'react';
import type { JSX } from 'react';
import {
  addRecordAction,
  groupAction,
  searchPeopleAction,
} from '@/app/(app)/clientes/portfolio-actions';
import { orText, type Portfolio } from '@/lib/crm/portfolio-types';
import { CheckIcon, CloseIcon, IconButton, PlusIcon, StarIcon } from '../icons';

type Agent = { agentId: string } | Record<string, never>;
type Run = () => Promise<{ ok: boolean; error?: string }>;
/** A change waiting for "¿Seguro?". */
interface Ask {
  text: string;
  run: Run;
}

const CHIP = 'rounded-full bg-neutral-100 px-2.5 py-0.5 text-[13px] text-neutral-700';
const INPUT = 'w-full rounded-md border border-neutral-300 px-2.5 py-1.5 text-sm';

function Confirm(props: {
  ask: Ask;
  pending: boolean;
  onNo: () => void;
  onYes: () => void;
}): JSX.Element {
  return (
    <div className="flex items-center gap-2 rounded-md bg-neutral-50 px-3 py-1.5 text-sm">
      <span className="flex-1">{props.ask.text}</span>
      <IconButton label="No" onClick={props.onNo}>
        <CloseIcon />
      </IconButton>
      <IconButton label="Sí" disabled={props.pending} onClick={props.onYes}>
        <CheckIcon />
      </IconButton>
    </div>
  );
}

const CHIP_BUTTON = `${CHIP} press hover:bg-neutral-200`;

interface MemberProps {
  personId: string;
  agent: Agent;
  onRun: (run: Run) => void;
  onAsk: (ask: Ask) => void;
}

/** Clients whose name matches (one click adds them) and, for a name not found, a new person. */
function Matches(
  props: MemberProps & { found: { id: string; name: string }[]; name: string },
): JSX.Element {
  const { personId, agent, name } = props;
  return (
    <div className="flex flex-wrap gap-1.5">
      {props.found
        .filter((f) => f.id !== personId)
        .map((f) => (
          <button
            key={f.id}
            type="button"
            className={CHIP_BUTTON}
            onClick={() => {
              props.onRun(() =>
                groupAction({ op: 'add', contactId: f.id, mainId: personId, ...agent }),
              );
            }}
          >
            + {f.name}
          </button>
        ))}
      {name.length >= 3 ? (
        <button
          type="button"
          className={CHIP_BUTTON}
          onClick={() => {
            props.onAsk({
              text: `¿Crear a ${name}?`,
              run: () =>
                addRecordAction({
                  kind: 'person',
                  fields: { name },
                  contactId: personId,
                  ...agent,
                }),
            });
          }}
        >
          + Nueva: {name}
        </button>
      ) : null}
    </div>
  );
}

function AddMember(props: MemberProps): JSX.Element {
  const [q, setQ] = useState('');
  const [found, setFound] = useState<{ id: string; name: string }[]>([]);
  return (
    <div className="space-y-2 pt-1">
      <input
        className={INPUT}
        placeholder="Nombre"
        aria-label="Buscar o crear integrante"
        value={q}
        maxLength={80}
        onChange={(e) => {
          setQ(e.target.value);
          void searchPeopleAction({ q: e.target.value, ...props.agent }).then(setFound);
        }}
      />
      <Matches {...props} found={found} name={q.trim()} />
    </div>
  );
}

function GroupRow(props: {
  group: Portfolio['group'];
  personId: string;
  agent: Agent;
  onAsk: (ask: Ask) => void;
  onAdd: () => void;
}): JSX.Element {
  const { group, personId, agent, onAsk } = props;
  const people = [
    ...(group.main === null ? [] : [{ ...group.main, main: true }]),
    ...group.members.map((m) => ({ ...m, main: false })),
  ];
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {people.map((m) => (
        <span key={m.id} className={CHIP}>
          {m.main ? '★ ' : ''}
          {orText(m.name, 'Sin nombre')}
        </span>
      ))}
      {group.main === null ? null : (
        <>
          <IconButton
            label="Hacer principal"
            onClick={() => {
              onAsk({
                text: '¿Hacer principal?',
                run: () => groupAction({ op: 'make_main', contactId: personId, ...agent }),
              });
            }}
          >
            <StarIcon />
          </IconButton>
          <IconButton
            label="Sacar del grupo"
            onClick={() => {
              onAsk({
                text: '¿Sacar del grupo?',
                run: () => groupAction({ op: 'remove', contactId: personId, ...agent }),
              });
            }}
          >
            <CloseIcon />
          </IconButton>
        </>
      )}
      <IconButton label="Agregar integrante" onClick={props.onAdd}>
        <PlusIcon />
      </IconButton>
    </div>
  );
}

export function GroupActions(props: {
  portfolio: Portfolio;
  agentId?: string | undefined;
  onDone: () => void;
}): JSX.Element {
  const { person, group } = props.portfolio;
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const [ask, setAsk] = useState<Ask | null>(null);
  const [adding, setAdding] = useState(false);
  const agent: Agent = props.agentId === undefined ? {} : { agentId: props.agentId };
  const run = (action: Run): void => {
    start(async () => {
      const res = await action();
      setAsk(null);
      if (!res.ok) setError(res.error ?? 'No se pudo guardar.');
      else props.onDone();
    });
  };
  return (
    <div className="space-y-2 pt-1 text-sm">
      <GroupRow
        group={group}
        personId={person.id}
        agent={agent}
        onAsk={setAsk}
        onAdd={() => {
          setAdding(!adding);
        }}
      />
      {adding ? <AddMember personId={person.id} agent={agent} onRun={run} onAsk={setAsk} /> : null}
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
      {error === undefined ? null : <p className="text-red-700">{error}</p>}
    </div>
  );
}
