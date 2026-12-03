'use server';

// Owner-only: name or remove admins. Each call re-checks the session; the form is never trusted.
import { revalidatePath } from 'next/cache';
import { currentAdmin, grantAdmin, isUuid, listAccounts, revokeAdmin } from '@/lib/admin/admins';

async function ownerId(): Promise<string> {
  const admin = await currentAdmin();
  if (admin?.role !== 'owner') throw new Error('Solo un dueño puede cambiar administradores.');
  return admin.id;
}

function target(form: FormData): string {
  const id = form.get('userId');
  if (typeof id !== 'string' || !isUuid(id)) throw new Error('Cuenta no válida.');
  return id;
}

export async function grantAdminAction(form: FormData): Promise<void> {
  const owner = await ownerId();
  const id = target(form);
  if (!(await listAccounts()).some((a) => a.id === id)) throw new Error('Esa cuenta no existe.');
  await grantAdmin(owner, id);
  revalidatePath('/admin');
}

export async function revokeAdminAction(form: FormData): Promise<void> {
  const owner = await ownerId();
  await revokeAdmin(owner, target(form));
  revalidatePath('/admin');
}
