'use client';

import { useCallback, useEffect, useRef, useState, type JSX } from 'react';
import {
  findIntakeClientsAction,
  searchIntakeClientsAction,
} from '@/app/(app)/clientes/new-client-actions';
import { normalizeSearch } from '@/lib/crm/fuzzy';
import { intakeQuerySchema, type ExistingClient, type ExistingQuery } from '@/lib/crm/new-client';
import { Button } from '../controls/button';
import { ChevronIcon, UserIcon } from '../icons';

const SEARCH_DEBOUNCE_MS = 220;

interface MatchResult {
  key: string;
  clients: readonly ExistingClient[];
  incomplete: boolean;
}

export function useIntakeMatches(
  query: ExistingQuery | null,
  viewAs: string | undefined,
): {
  clients: readonly ExistingClient[];
  incomplete: boolean;
  pending: boolean;
  retry: () => void;
} {
  const key = query === null ? null : JSON.stringify(query);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<MatchResult>();
  useEffect(() => {
    if (key === null) return;
    let current = true;
    const input = intakeQuerySchema.safeParse(JSON.parse(key));
    void (
      input.success
        ? findIntakeClientsAction(input.data, viewAs)
        : Promise.resolve({ clients: [], incomplete: true })
    ).then(
      (match) => {
        if (current) setResult({ key, ...match });
      },
      () => {
        if (current) setResult({ key, clients: [], incomplete: true });
      },
    );
    return () => {
      current = false;
    };
  }, [key, viewAs, attempt]);
  const active = key !== null && result?.key === key ? result : undefined;
  return {
    clients: active?.clients ?? [],
    incomplete: active?.incomplete ?? false,
    pending: key !== null && active === undefined,
    retry: () => {
      setResult(undefined);
      setAttempt((previous) => previous + 1);
    },
  };
}

export function SuggestedClients(props: {
  clients: readonly ExistingClient[];
  onSelect: (client: ExistingClient) => void;
}): JSX.Element {
  return (
    <ul className="divide-y divide-neutral-200 overflow-hidden rounded-lg border border-neutral-200">
      {props.clients.map((client) => (
        <li key={client.id}>
          <button
            type="button"
            className="press flex w-full items-center gap-3 px-3.5 py-3 text-left text-sm hover:bg-neutral-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-neutral-700 disabled:opacity-50"
            onClick={() => {
              props.onSelect(client);
            }}
          >
            <span className="text-neutral-600">
              <UserIcon />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-medium break-words">{client.name}</span>
              {client.reason === '' ? null : (
                <span className="block text-xs text-neutral-600">{client.reason}</span>
              )}
            </span>
            <ChevronIcon />
          </button>
        </li>
      ))}
    </ul>
  );
}

export function ClientSearch(props: {
  viewAs: string | undefined;
  onSelect: (client: ExistingClient) => void;
}): JSX.Element {
  const [name, setName] = useState('');
  const [found, setFound] = useState<ExistingClient[]>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const latest = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const normalized = normalizeSearch(name);
  const canSearch = normalized.length >= 2;

  const runSearch = useCallback(
    async (rawQuery: string): Promise<void> => {
      const id = ++latest.current;
      setPending(true);
      setError(false);
      try {
        const result = await searchIntakeClientsAction({
          q: rawQuery.trim(),
          ...(props.viewAs === undefined ? {} : { agentId: props.viewAs }),
        });
        if (id !== latest.current) return;
        if (!result.ok) {
          setFound(undefined);
          setError(true);
        } else {
          setFound(result.clients);
        }
      } catch {
        if (id !== latest.current) return;
        setFound(undefined);
        setError(true);
      } finally {
        if (id === latest.current) setPending(false);
      }
    },
    [props.viewAs],
  );

  useEffect(() => {
    if (!canSearch) return;
    timer.current = setTimeout(() => {
      timer.current = null;
      void runSearch(name);
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      if (timer.current !== null) {
        clearTimeout(timer.current);
        timer.current = null;
      }
    };
  }, [canSearch, name, runSearch]);

  function handleNameChange(next: string): void {
    setName(next);
    setError(false);
    if (normalizeSearch(next).length < 2) {
      if (timer.current !== null) {
        clearTimeout(timer.current);
        timer.current = null;
      }
      ++latest.current;
      setPending(false);
      setFound(undefined);
    }
  }

  return (
    <div className="space-y-2">
      <form
        className="space-y-1.5"
        onSubmit={(event) => {
          event.preventDefault();
          if (timer.current !== null) {
            clearTimeout(timer.current);
            timer.current = null;
          }
          if (canSearch) void runSearch(name);
        }}
      >
        <label htmlFor="intake-client-search" className="block text-[13px] font-medium">
          Buscar cliente
        </label>
        <div className="flex items-center gap-2">
          <input
            id="intake-client-search"
            type="search"
            value={name}
            maxLength={120}
            onChange={(event) => {
              handleNameChange(event.target.value);
            }}
            className="min-h-9 min-w-0 flex-1 rounded-md border border-neutral-200 px-3 text-sm placeholder:text-neutral-500 focus:border-neutral-600 focus:outline-none"
            placeholder="Nombre, RFC o teléfono"
          />
          <Button type="submit" disabled={pending || !canSearch}>
            Buscar
          </Button>
        </div>
      </form>
      {pending ? (
        <p role="status" className="text-sm text-neutral-600">
          Buscando…
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-red-700">
          No se pudo buscar. Intenta de nuevo.
        </p>
      ) : null}
      {!pending && !error && found?.length === 0 ? (
        <p role="status" className="text-sm text-neutral-600">
          No encontramos clientes con esa búsqueda.
        </p>
      ) : null}
      {found !== undefined && found.length > 0 ? (
        <SuggestedClients clients={found} onSelect={props.onSelect} />
      ) : null}
    </div>
  );
}
