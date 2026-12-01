import 'server-only';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { legacyContactSchema } from './legacy-links';
import type { LegacyContact, LegacyDirectory } from './legacy-links';
import type { PortalResult } from './result';

const PAGE_SIZE = 200;
const MAX_CONTACTS = 5000;

/** A bounded, fully paged directory. Short pages are not evidence of the end of a capped API. */
async function contactsForTenant(
  tenantId: string,
): Promise<PortalResult<readonly LegacyContact[]>> {
  const supabase = await createClient();
  const contacts: LegacyContact[] = [];
  let offset = 0;
  while (offset <= MAX_CONTACTS) {
    const result = await supabase
      .from('contacts')
      .select('id,agent_id,name,wa_id')
      .eq('agent_id', tenantId)
      .order('id')
      .range(offset, offset + PAGE_SIZE - 1);
    if (result.error !== null) return { ok: false, error: 'unavailable' };
    const rows = z.array(legacyContactSchema).safeParse(result.data);
    if (!rows.success || rows.data.some((row) => row.agent_id !== tenantId))
      return { ok: false, error: 'invalid_data' };
    if (rows.data.length === 0) return { ok: true, value: contacts };
    contacts.push(...rows.data);
    if (contacts.length > MAX_CONTACTS) return { ok: false, error: 'unavailable' };
    offset += rows.data.length;
  }
  return { ok: false, error: 'unavailable' };
}

export function legacyDirectory(tenantId: string): LegacyDirectory {
  return { list: () => contactsForTenant(tenantId) };
}
