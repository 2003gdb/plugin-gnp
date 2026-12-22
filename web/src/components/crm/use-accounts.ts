'use client';

// The accounts list. A removed account leaves the list at once and is deleted when the undo
// bar ends; "Deshacer" before then keeps it. If deleting fails, it comes back with the error.
import { useCallback, useEffect, useRef, useState } from 'react';
import { removePortfolioAccount } from '@/app/actions/accounts';
import type { CreatedPortfolioAccount, PortfolioAccount } from '@/types';
import { UNDO_MS } from './undo-bar';

export type NewAccess = Omit<CreatedPortfolioAccount, 'account'>;

interface Removed {
  account: PortfolioAccount;
  index: number;
}

const REMOVE_ERROR = 'No se pudo quitar la cuenta. Intenta de nuevo.';

interface AccountsState {
  accounts: PortfolioAccount[];
  /** Temporary access of the accounts created on this page, by account id. */
  access: Record<string, NewAccess>;
  removed: Removed | null;
  error: string | null;
  add: (created: CreatedPortfolioAccount) => void;
  remove: (account: PortfolioAccount) => void;
  undo: () => void;
}

export function useAccounts(initial: PortfolioAccount[]): AccountsState {
  const [accounts, setAccounts] = useState(initial);
  const [access, setAccess] = useState<Record<string, NewAccess>>({});
  const [removed, setRemoved] = useState<Removed | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef<{ removed: Removed; timer: ReturnType<typeof setTimeout> } | null>(null);

  const restore = useCallback(({ account, index }: Removed): void => {
    setAccounts((list) => [...list.slice(0, index), account, ...list.slice(index)]);
  }, []);

  const commit = useCallback((): void => {
    const current = pending.current;
    if (current === null) return;
    pending.current = null;
    clearTimeout(current.timer);
    setRemoved(null);
    void removePortfolioAccount(current.removed.account.id).then(
      (result) => {
        if (result.ok) return;
        restore(current.removed);
        setError(result.error);
      },
      () => {
        restore(current.removed);
        setError(REMOVE_ERROR);
      },
    );
  }, [restore]);

  // Leaving the page before the bar ends still removes the account.
  useEffect(() => commit, [commit]);

  return {
    accounts,
    access,
    removed,
    error,
    add: ({ account, ...created }: CreatedPortfolioAccount) => {
      setError(null);
      setAccounts((list) => [...list, account]);
      setAccess((map) => ({ ...map, [account.id]: created }));
    },
    remove: (account: PortfolioAccount) => {
      commit();
      setError(null);
      const next = { account, index: accounts.indexOf(account) };
      setRemoved(next);
      setAccounts((list) => list.filter((a) => a.id !== account.id));
      pending.current = { removed: next, timer: setTimeout(commit, UNDO_MS) };
    },
    undo: () => {
      const current = pending.current;
      if (current === null) return;
      pending.current = null;
      clearTimeout(current.timer);
      restore(current.removed);
      setRemoved(null);
    },
  };
}
