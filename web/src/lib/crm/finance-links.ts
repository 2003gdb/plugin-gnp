import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';

export async function financeClientLinks(
  agent: string,
  ids: string[],
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const db = createAdminClient();
  for (let offset = 0; offset < ids.length; offset += 100) {
    const { data, error } = await db
      .from('policy_people')
      .select('policy_id, contact_id')
      .eq('agent_id', agent)
      .eq('role', 'contratante')
      .in('policy_id', ids.slice(offset, offset + 100))
      .order('contact_id');
    if (error !== null) throw new Error('No se pudieron cargar los clientes.');
    for (const row of data) result.set(row.policy_id, row.contact_id);
  }
  return result;
}
