'use server';

import { revalidatePath } from 'next/cache';
import { getCurrentAgent } from '@/lib/auth';
import { saveContactMetadata } from '@/lib/crm/metadata';
import type { ContactFieldResult } from '@/lib/crm/metadata';
import { compareAndSaveMetadata } from '@/lib/crm/metadata-store';
import { enginePortalSession } from '@/lib/engine-portal/server';
import { createClient } from '@/lib/supabase/server';
import { logger } from '@/platform/logger';
import type { ActionResult } from '@/types';

export type { ContactFieldResult } from '@/lib/crm/metadata';

/** Only directory metadata. Messages, facts and assistant settings belong to engine actions. */
export async function updateContactField(
  contactId: string,
  input: unknown,
): Promise<ContactFieldResult> {
  return saveContactMetadata(contactId, input, {
    identity: async () => {
      const session = await enginePortalSession();
      if (!session.ok) return null;
      const agent = await getCurrentAgent();
      if (agent === null) return null;
      return { tenantId: session.value.tenantId, agentId: agent.id, role: session.value.role };
    },
    compareAndSave: compareAndSaveMetadata,
  });
}
export async function updateAgentName(name: string): Promise<ActionResult> {
  if (typeof name !== 'string') return { ok: false, error: 'Nombre no válido.' };
  const trimmed = name.trim();
  if (trimmed === '' || trimmed.length > 80)
    return { ok: false, error: 'Escribe tu nombre, de hasta 80 caracteres.' };
  const agent = await getCurrentAgent();
  if (agent === null) return { ok: false, error: 'Tu sesión terminó. Vuelve a entrar.' };
  const db = await createClient();
  const result = await db.from('agents').update({ name: trimmed }).eq('id', agent.id);
  if (result.error !== null) {
    logger.error('update_agent_name_failed', { code: result.error.code });
    return { ok: false, error: 'No se pudo guardar. Intenta de nuevo.' };
  }
  revalidatePath('/ajustes');
  return { ok: true };
}
