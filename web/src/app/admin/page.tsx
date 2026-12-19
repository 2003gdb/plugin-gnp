import { redirect } from 'next/navigation';
import type { JSX } from 'react';
import { ControlBox } from '@/components/crm/controls/field';
import { SelectInput } from '@/components/crm/controls/select-input';
import { isUuid, listAccounts, listAdmins, requireAdmin, type Account } from '@/lib/admin/admins';
import { grantAdminAction, revokeAdminAction } from './actions';

// Admin home: pick an account to see as that agent (read-only) and, for owners, name or remove admins.
// Anyone else gets a plain 404.
const label = (a: Account): string =>
  `${a.name !== '' ? a.name : 'Sin nombre'}${a.email !== '' ? ` · ${a.email}` : ''}`;

const BUTTON = 'rounded-md bg-neutral-900 px-4 py-2 text-white';

function AccountSelect({
  name,
  prompt,
  accounts,
}: {
  name: string;
  prompt: string;
  accounts: Account[];
}): JSX.Element {
  return (
    <div className="min-w-0 flex-1">
      <ControlBox>
        <SelectInput
          label={prompt}
          name={name}
          required
          defaultValue=""
          options={[
            { value: '', label: prompt, disabled: true },
            ...accounts.map((a) => ({ value: a.id, label: label(a) })),
          ]}
        />
      </ControlBox>
    </div>
  );
}

function AdminList({
  accounts,
  ids,
  owners,
}: {
  accounts: Account[];
  ids: string[];
  owners: string[];
}): JSX.Element {
  return (
    <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200">
      {accounts
        .filter((a) => ids.includes(a.id) || owners.includes(a.id))
        .map((a) => (
          <li key={a.id} className="flex items-center justify-between px-4 py-2">
            <span>{label(a)}</span>
            {owners.includes(a.id) ? (
              <span className="text-sm text-neutral-500">Dueño</span>
            ) : (
              <form action={revokeAdminAction}>
                <input type="hidden" name="userId" value={a.id} />
                <button className="text-sm text-red-700 underline">Quitar</button>
              </form>
            )}
          </li>
        ))}
    </ul>
  );
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ ver?: string }>;
}): Promise<JSX.Element> {
  const admin = await requireAdmin();
  const { ver = '' } = await searchParams;
  if (isUuid(ver)) redirect(`/admin/ver/${ver}/clientes`);
  const [accounts, { owners, admins }] = await Promise.all([listAccounts(), listAdmins()]);
  const candidates = accounts.filter((a) => !admins.includes(a.id) && !owners.includes(a.id));
  return (
    <main className="mx-auto max-w-3xl space-y-8 px-5 py-8">
      <h1 className="text-[22px] font-semibold">Administración</h1>
      <section className="space-y-2">
        <h2 className="font-medium">Ver una cuenta (solo lectura)</h2>
        <form action="/admin" className="flex gap-2">
          <AccountSelect name="ver" prompt="Elige una cuenta" accounts={accounts} />
          <button className={BUTTON}>Ver</button>
        </form>
      </section>
      <section className="space-y-2">
        <h2 className="font-medium">Administradores</h2>
        <AdminList accounts={accounts} ids={admins} owners={owners} />
        {admin.role === 'owner' && candidates.length > 0 && (
          <form action={grantAdminAction} className="flex gap-2">
            <AccountSelect
              name="userId"
              prompt="Elige una cuenta para hacerla admin"
              accounts={candidates}
            />
            <button className={BUTTON}>Hacer admin</button>
          </form>
        )}
        <p className="text-sm text-neutral-500">
          Un admin solo puede ver cuentas. Solo los dueños nombran o quitan admins.
        </p>
      </section>
    </main>
  );
}
