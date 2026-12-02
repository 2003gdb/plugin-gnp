'use client';

// The person's group: who is the main person and who else is in it, with the three changes the owner and
// admins can make. Each change asks to confirm first.
import { useState, useTransition } from 'react';
import type { JSX } from 'react';
import {
  addRecordAction,
  groupAction,
  searchPeopleAction,
} from '@/app/(app)/clientes/portfolio-actions';
import type { Portfolio } from '@/lib/crm/portfolio-types';

const BTN = 'rounded-md border border-neutral-300 px-2.5 py-1 text-xs';

/** A change waiting for "Sí, confirmar". */
interface Ask {
  text: string;
  run: () => Promise<{ ok: boolean; error?: string }>;
}
type Agent = { agentId: string } | Record<string, never>;

function GroupStatus({ group }: { group: Portfolio['group'] }): JSX.Element {
  return (
    <>
      <p>
        {group.main !== null
          ? `Integrante del grupo de ${group.main.name}.`
          : group.members.length > 0
            ? 'Persona principal del grupo.'
            : 'Sin grupo.'}
      </p>
      {group.members.length > 0 ? (
        <ul className="list-disc pl-5 text-neutral-600">
          {group.members.map((m) => (
            <li key={m.id}>{m.name === '' ? 'Sin nombre' : m.name}</li>
          ))}
        </ul>
      ) : null}
    </>
  );
}

function MemberButtons(props: {
  personId: string;
  agent: Agent;
  onAsk: (ask: Ask) => void;
}): JSX.Element {
  const { personId, agent, onAsk } = props;
  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        className={BTN}
        onClick={() => {
          onAsk({
            text: 'Hacer a esta persona la principal del grupo',
            run: () => groupAction({ op: 'make_main', contactId: personId, ...agent }),
          });
        }}
      >
        Hacer principal
      </button>
      <button
        type="button"
        className={BTN}
        onClick={() => {
          onAsk({
            text: 'Sacar a esta persona del grupo',
            run: () => groupAction({ op: 'remove', contactId: personId, ...agent }),
          });
        }}
      >
        Sacar del grupo
      </button>
    </div>
  );
}

function ConfirmBox(props: {
  text: string;
  pending: boolean;
  onNo: () => void;
  onYes: () => void;
}): JSX.Element {
  return (
    <div className="rounded-md border border-neutral-300 p-3">
      <p className="mb-2">¿Confirmas? {props.text}.</p>
      <div className="flex gap-2">
        <button type="button" className={BTN} onClick={props.onNo}>
          No
        </button>
        <button
          type="button"
          disabled={props.pending}
          className="rounded-md bg-neutral-900 px-2.5 py-1 text-xs text-white"
          onClick={props.onYes}
        >
          {props.pending ? 'Guardando…' : 'Sí, confirmar'}
        </button>
      </div>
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
  const agent: Agent = props.agentId === undefined ? {} : { agentId: props.agentId };
  const run = (): void => {
    if (ask === null) return;
    start(async () => {
      const res = await ask.run();
      setAsk(null);
      if (!res.ok) setError(res.error ?? 'No se pudo guardar.');
      else props.onDone();
    });
  };
  return (
    <div className="space-y-2 text-sm">
      <GroupStatus group={group} />
      {group.main !== null ? (
        <MemberButtons personId={person.id} agent={agent} onAsk={setAsk} />
      ) : null}
      <AddMember personId={person.id} agent={agent} onAsk={setAsk} />
      {ask === null ? null : (
        <ConfirmBox
          text={ask.text}
          pending={pending}
          onNo={() => {
            setAsk(null);
          }}
          onYes={run}
        />
      )}
      {error === undefined ? null : <p className="text-red-700">{error}</p>}
    </div>
  );
}

function FoundPeople(props: {
  found: { id: string; name: string }[];
  personId: string;
  agent: Agent;
  onAsk: (ask: Ask) => void;
}): JSX.Element {
  return (
    <ul className="space-y-1">
      {props.found
        .filter((f) => f.id !== props.personId)
        .map((f) => (
          <li key={f.id}>
            <button
              type="button"
              className="text-left text-sm underline"
              onClick={() => {
                props.onAsk({
                  text: `Agregar a ${f.name} a este grupo`,
                  run: () =>
                    groupAction({
                      op: 'add',
                      contactId: f.id,
                      mainId: props.personId,
                      ...props.agent,
                    }),
                });
              }}
            >
              {f.name}
            </button>
          </li>
        ))}
    </ul>
  );
}

function NewPerson(props: {
  personId: string;
  agent: Agent;
  onAsk: (ask: Ask) => void;
}): JSX.Element {
  const [name, setName] = useState('');
  return (
    <div className="flex gap-2">
      <input
        className="flex-1 rounded-md border border-neutral-300 px-2 py-1 text-sm"
        placeholder="O persona nueva: nombre completo"
        value={name}
        maxLength={80}
        onChange={(e) => {
          setName(e.target.value);
        }}
      />
      <button
        type="button"
        disabled={name.trim().length < 3}
        className={BTN}
        onClick={() => {
          props.onAsk({
            text: `Crear a ${name.trim()} y agregarla al grupo`,
            run: () =>
              addRecordAction({
                kind: 'person',
                fields: { name },
                contactId: props.personId,
                ...props.agent,
              }),
          });
        }}
      >
        Crear
      </button>
    </div>
  );
}

function AddMember(props: {
  personId: string;
  agent: Agent;
  onAsk: (ask: Ask) => void;
}): JSX.Element {
  const [q, setQ] = useState('');
  const [found, setFound] = useState<{ id: string; name: string }[]>([]);
  return (
    <details className="rounded-md border border-neutral-200 p-2">
      <summary className="cursor-pointer text-xs">Agregar integrante</summary>
      <div className="mt-2 space-y-2">
        <input
          className="w-full rounded-md border border-neutral-300 px-2 py-1 text-sm"
          placeholder="Buscar cliente por nombre"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            void searchPeopleAction({ q: e.target.value, ...props.agent }).then(setFound);
          }}
        />
        <FoundPeople found={found} {...props} />
        <NewPerson {...props} />
      </div>
    </details>
  );
}
