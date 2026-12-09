'use client';

// While the agent reviews, look for a client of theirs that is probably the same person.
import { useEffect, useRef, useState } from 'react';
import { findExistingClientsAction } from '@/app/(app)/clientes/new-client-actions';
import type { ExistingClient, ExistingQuery } from '@/lib/crm/new-client';

// Server actions run one at a time: fewer lookups while typing keep Confirmar from waiting behind them.
const WAIT_MS = 800;

export function useExistingClients(
  query: ExistingQuery,
  options: { enabled: boolean; saving: boolean; viewAs: string | undefined },
): readonly ExistingClient[] {
  const [found, setFound] = useState<readonly ExistingClient[]>([]);
  // `key` is the query's content (the object is new on every render); the ref holds its latest value.
  const key = JSON.stringify(query);
  const latest = useRef(query);
  useEffect(() => {
    latest.current = query;
  });
  const { enabled, saving, viewAs } = options;
  // No lookup while saving. When a save fails the lookup runs again: the client may have been created
  // even though the answer was lost, and then it shows as already existing instead of a second copy.
  useEffect(() => {
    if (!enabled || saving) return;
    let current = true;
    const timer = setTimeout(() => {
      findExistingClientsAction(latest.current, viewAs)
        .then((clients) => {
          if (current) setFound(clients);
        })
        // A failed lookup only means no warning: saving still works and the agent can search.
        .catch(() => {
          if (current) setFound([]);
        });
    }, WAIT_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [key, enabled, saving, viewAs]);
  return enabled ? found : [];
}
