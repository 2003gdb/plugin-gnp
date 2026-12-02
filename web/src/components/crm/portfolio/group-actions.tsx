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

export function GroupActions(props: {
  portfolio: Portfolio;
  agentId?: string | undefined;
  onDone: () => void;
}): JSX.Element {
  const { person, group } = props.portfolio;
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const [ask, setAsk] = useState<{
    text: string;
    run: () => Promise<{ ok: boolean; error?: string }>;
  } | null>(null);
  const agent = props.agentId === undefined ? {} : { agentId: props.agentId };
  const run = (): void => {
    if (ask === null) return;
    start(async () => {
      const res = await ask.run();
      setAsk(null);
      if (!res.ok) setError(res.error ?? 'No se pudo guardar.');
      else props.onDone();
    });
  };
  const isMember = group.main !== null;
  return (
    <div className="space-y-2 text-sm">
      <p>
        {isMember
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
      <div className="flex flex-wrap gap-2">
        {isMember ? (
          <>
            <button
              type="button"
              className={BTN}
              onClick={() => {
                setAsk({
                  text: 'Hacer a esta persona la principal del grupo',
                  run: () => groupAction({ op: 'make_main', contactId: person.id, ...agent }),
                });
              }}
            >
              Hacer principal
            </button>
            <button
              type="button"
              className={BTN}
              onClick={() => {
                setAsk({
                  text: 'Sacar a esta persona del grupo',
                  run: () => groupAction({ op: 'remove', contactId: person.id, ...agent }),
                });
              }}
            >
              Sacar del grupo
            </button>
          </>
        ) : null}
      </div>
      <AddMember personId={person.id} agentId={props.agentId} onAsk={setAsk} />
      {ask === null ? null : (
        <div className="rounded-md border border-neutral-300 p-3">
          <p className="mb-2">¿Confirmas? {ask.text}.</p>
          <div className="flex gap-2">
            <button
              type="button"
              className={BTN}
              onClick={() => {
                setAsk(null);
              }}
            >
              No
            </button>
            <button
              type="button"
              disabled={pending}
              className="rounded-md bg-neutral-900 px-2.5 py-1 text-xs text-white"
              onClick={run}
            >
              {pending ? 'Guardando…' : 'Sí, confirmar'}
            </button>
          </div>
        </div>
      )}
      {error === undefined ? null : <p className="text-red-700">{error}</p>}
    </div>
  );
}

function AddMember(props: {
  personId: string;
  agentId?: string | undefined;
  onAsk: (a: { text: string; run: () => Promise<{ ok: boolean; error?: string }> }) => void;
}): JSX.Element {
  const [q, setQ] = useState('');
  const [found, setFound] = useState<{ id: string; name: string }[]>([]);
  const [newName, setNewName] = useState('');
  const agent = props.agentId === undefined ? {} : { agentId: props.agentId };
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
            void searchPeopleAction({ q: e.target.value, ...agent }).then(setFound);
          }}
        />
        <ul className="space-y-1">
          {found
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
                          ...agent,
                        }),
                    });
                  }}
                >
                  {f.name}
                </button>
              </li>
            ))}
        </ul>
        <div className="flex gap-2">
          <input
            className="flex-1 rounded-md border border-neutral-300 px-2 py-1 text-sm"
            placeholder="O persona nueva: nombre completo"
            value={newName}
            maxLength={80}
            onChange={(e) => {
              setNewName(e.target.value);
            }}
          />
          <button
            type="button"
            disabled={newName.trim().length < 3}
            className={BTN}
            onClick={() => {
              props.onAsk({
                text: `Crear a ${newName.trim()} y agregarla al grupo`,
                run: () =>
                  addRecordAction({
                    kind: 'person',
                    fields: { name: newName },
                    contactId: props.personId,
                    ...agent,
                  }),
              });
            }}
          >
            Crear
          </button>
        </div>
      </div>
    </details>
  );
}
