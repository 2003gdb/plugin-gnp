import { notFound, redirect } from 'next/navigation';
import type { JSX } from 'react';
import { currentAdmin, isUuid, listAccounts, listAdmins, type Account } from '@/lib/admin/admins';
import { grantAdminAction, revokeAdminAction } from './actions';

// Admin home: pick an account to see as that agent (read-only) and, for owners, name or remove admins.
// Anyone else gets a plain 404.
const label = (a: Account): string =>
  `${a.name !== '' ? a.name : 'Sin nombre'}${a.email !== '' ? ` · ${a.email}` : ''}`;

const SELECT = 'w-full rounded-md border border-neutral-300 bg-white px-3 py-2';
const BUTTON = 'rounded-md bg-neutral-900 px-4 py-2 text-white';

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
  const admin = await currentAdmin();
  if (admin === null) notFound();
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
          <select name="ver" className={SELECT} required defaultValue="">
            <option value="" disabled>
              Elige una cuenta
            </option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {label(a)}
              </option>
            ))}
          </select>
          <button className={BUTTON}>Ver</button>
        </form>
      </section>
      <section className="space-y-2">
        <h2 className="font-medium">Administradores</h2>
        <AdminList accounts={accounts} ids={admins} owners={owners} />
        {admin.role === 'owner' && candidates.length > 0 && (
          <form action={grantAdminAction} className="flex gap-2">
            <select name="userId" className={SELECT} required defaultValue="">
              <option value="" disabled>
                Elige una cuenta para hacerla admin
              </option>
              {candidates.map((a) => (
                <option key={a.id} value={a.id}>
                  {label(a)}
                </option>
              ))}
            </select>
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
