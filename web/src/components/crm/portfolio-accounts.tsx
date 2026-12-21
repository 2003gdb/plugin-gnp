'use client';

// Accounts that share this portfolio: the admin who created it and the accounts they added.
// Visual prototype: added and removed accounts live only in this page's state until approved.
import { useRef, useState, type JSX, type SubmitEvent } from 'react';
import { AccountAccess, temporaryPassword } from './account-access';
import { Avatar } from './avatar';
import { Button } from './controls/button';
import { PropRow } from './controls/field';
import { TextInput } from './controls/text-input';
import { PlusIcon, TrashIcon, IconButton } from './icons';
import { UndoBar, UNDO_MS } from './undo-bar';

interface Account {
  id: string;
  name: string;
  email: string;
  admin: boolean;
  /** Set until the person chooses their own password. */
  tempPassword: string | null;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function AccountRow({
  account,
  isYou,
  onRemove,
}: {
  account: Account;
  isYou: boolean;
  onRemove: (() => void) | null;
}): JSX.Element {
  // Open right after creating it: the admin is usually next to the person.
  const [open, setOpen] = useState(account.tempPassword !== null);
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
        {account.tempPassword === null ? null : (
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
      {open && account.tempPassword !== null ? (
        <AccountAccess password={account.tempPassword} />
      ) : null}
    </div>
  );
}

function AddAccountForm({
  taken,
  onAdd,
  onCancel,
}: {
  taken: (email: string) => boolean;
  onAdd: (name: string, email: string) => void;
  onCancel: () => void;
}): JSX.Element {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);

  function submit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const problem =
      name.trim() === ''
        ? 'Escribe su nombre.'
        : !EMAIL.test(cleanEmail)
          ? 'Revisa el correo.'
          : taken(cleanEmail)
            ? 'Ese correo ya tiene acceso.'
            : null;
    setError(problem);
    if (problem === null) onAdd(name.trim(), cleanEmail);
  }

  return (
    <form onSubmit={submit} className="space-y-3 px-4 py-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <PropRow label="Nombre" stacked>
          <TextInput
            label="Nombre"
            value={name}
            onChange={setName}
            placeholder="Ana López"
            autoFocus
          />
        </PropRow>
        <PropRow label="Correo" stacked>
          <TextInput
            label="Correo"
            value={email}
            onChange={setEmail}
            placeholder="ana@correo.com"
          />
        </PropRow>
      </div>
      {error === null ? null : (
        <p role="alert" className="text-[13px] text-red-600">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
        <Button variant="primary" type="submit">
          Crear cuenta
        </Button>
      </div>
    </form>
  );
}

interface Removed {
  account: Account;
  index: number;
}

/** The list, with a removed account kept for a few seconds so "Deshacer" can bring it back. */
function useAccounts(owner: Account): {
  accounts: Account[];
  removed: Removed | null;
  add: (account: Account) => void;
  remove: (account: Account) => void;
  undo: () => void;
} {
  const [accounts, setAccounts] = useState<Account[]>([owner]);
  const [removed, setRemoved] = useState<Removed | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  return {
    accounts,
    removed,
    add: (account) => {
      setAccounts((list) => [...list, account]);
    },
    remove: (account) => {
      setRemoved({ account, index: accounts.indexOf(account) });
      setAccounts((list) => list.filter((a) => a.id !== account.id));
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        setRemoved(null);
      }, UNDO_MS);
    },
    undo: () => {
      if (removed === null) return;
      clearTimeout(timer.current);
      setAccounts((list) => [
        ...list.slice(0, removed.index),
        removed.account,
        ...list.slice(removed.index),
      ]);
      setRemoved(null);
    },
  };
}

export function PortfolioAccounts({
  name,
  email,
  readOnly,
}: {
  name: string;
  email: string;
  readOnly: boolean;
}): JSX.Element {
  const { accounts, removed, add, remove, undo } = useAccounts({
    id: 'you',
    name,
    email,
    admin: true,
    tempPassword: null,
  });
  const [adding, setAdding] = useState(false);

  return (
    <section className="space-y-2">
      <h2 className="label-caps px-1 font-medium text-neutral-400">Cuentas</h2>
      <div className="divide-y divide-neutral-100 rounded-xl border border-neutral-200/80 bg-white">
        {accounts.map((account) => (
          <AccountRow
            key={account.id}
            account={account}
            isYou={account.id === 'you'}
            onRemove={
              readOnly || account.admin
                ? null
                : () => {
                    remove(account);
                  }
            }
          />
        ))}
        {readOnly ? null : adding ? (
          <AddAccountForm
            taken={(value) => accounts.some((a) => a.email === value)}
            onCancel={() => {
              setAdding(false);
            }}
            onAdd={(newName, newEmail) => {
              add({
                id: newEmail,
                name: newName,
                email: newEmail,
                admin: false,
                tempPassword: temporaryPassword(),
              });
              setAdding(false);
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
      </div>
      {removed === null ? null : (
        <UndoBar message={`Se quitó a ${removed.account.name}`} onUndo={undo} />
      )}
    </section>
  );
}
