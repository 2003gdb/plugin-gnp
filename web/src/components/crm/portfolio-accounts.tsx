'use client';

// Accounts that share this portfolio: the admin who owns it and the accounts they added.
// Only the admin adds or removes; everyone sees the list.
import { useState, type JSX } from 'react';
import { createPortfolioAccount } from '@/app/actions/accounts';
import type { PortfolioAccount } from '@/types';
import { AccountAccess } from './account-access';
import { AddAccountForm } from './add-account-form';
import { Avatar } from './avatar';
import { Button } from './controls/button';
import { PlusIcon, TrashIcon, IconButton } from './icons';
import { UndoBar } from './undo-bar';
import { useAccounts, type NewAccess } from './use-accounts';

function AccountRow({
  account,
  isYou,
  access,
  onRemove,
}: {
  account: PortfolioAccount;
  isYou: boolean;
  /** Only right after creating it; the temporary password is never stored. */
  access: NewAccess | undefined;
  onRemove: (() => void) | null;
}): JSX.Element {
  // Open right after creating it: the admin is usually next to the person.
  const [open, setOpen] = useState(access !== undefined);
  return (
    <div>
      <div className="flex items-center gap-3 px-4 py-3">
        <Avatar name={account.name} fallback={account.email} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">
            {account.name}
            {isYou ? <span className="font-normal text-neutral-500"> · Tú</span> : null}
          </p>
          <p className="truncate text-[13px] text-neutral-500">{account.email}</p>
        </div>
        {account.admin ? (
          <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-[12.5px] font-medium text-neutral-700">
            Admin
          </span>
        ) : null}
        {access === undefined ? null : (
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={open}
            onClick={() => {
              setOpen(!open);
            }}
          >
            {open ? 'Ocultar acceso' : 'Ver acceso'}
          </Button>
        )}
        {onRemove === null ? null : (
          <IconButton label={`Quitar a ${account.name}`} onClick={onRemove}>
            <TrashIcon />
          </IconButton>
        )}
      </div>
      {open && access !== undefined ? <AccountAccess {...access} /> : null}
    </div>
  );
}

export function PortfolioAccounts({
  initialAccounts,
  currentUserId,
  canManage,
}: {
  initialAccounts: PortfolioAccount[];
  currentUserId: string | null;
  canManage: boolean;
}): JSX.Element {
  const { accounts, access, removed, error, add, remove, undo } = useAccounts(initialAccounts);
  const [adding, setAdding] = useState(false);

  return (
    <section className="space-y-2">
      <h2 className="label-caps px-1 font-medium text-neutral-400">Cuentas</h2>
      <div className="divide-y divide-neutral-100 rounded-xl border border-neutral-200/80 bg-white">
        {accounts.map((account) => (
          <AccountRow
            key={account.id}
            account={account}
            isYou={account.id === currentUserId}
            access={access[account.id]}
            onRemove={
              !canManage || account.admin
                ? null
                : () => {
                    remove(account);
                  }
            }
          />
        ))}
        {!canManage ? null : adding ? (
          <AddAccountForm
            taken={(value) => accounts.some((a) => a.email === value)}
            onCancel={() => {
              setAdding(false);
            }}
            onCreate={async (name, email) => {
              const result = await createPortfolioAccount({ name, email });
              if (!result.ok) return result.error;
              if (result.data !== undefined) add(result.data);
              setAdding(false);
              return null;
            }}
          />
        ) : (
          <div className="px-2 py-1.5">
            <Button
              variant="ghost"
              icon={<PlusIcon />}
              onClick={() => {
                setAdding(true);
              }}
            >
              Agregar cuenta
            </Button>
          </div>
        )}
        {error === null ? null : (
          <p role="alert" className="px-4 py-3 text-[13px] text-red-600">
            {error}
          </p>
        )}
      </div>
      {removed === null ? null : (
        <UndoBar message={`Se quitó a ${removed.account.name}`} onUndo={undo} />
      )}
    </section>
  );
}
