import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Json } from '@/types/database';
import { checkContactName, type NameEditCheck } from './contact-name-policy';

const NAME_FIELDS = new Set(['name', 'person_type', 'first_names', 'last_name_1', 'last_name_2']);

/** Same owner and revision as the eventual write; no parsing or backfilling of historical names. */
export async function preflightContactName(
  db: SupabaseClient<Database>,
  edit: {
    tenantId: string;
    contactId: string;
    expectedUpdatedAt: string;
    field: string;
    value: Json;
  },
): Promise<NameEditCheck> {
  if (!NAME_FIELDS.has(edit.field)) return 'allowed';
  const { data, error } = await db
    .from('contacts')
    .select('name,person_type,first_names,last_name_1,last_name_2')
    .eq('agent_id', edit.tenantId)
    .eq('id', edit.contactId)
    .eq('updated_at', edit.expectedUpdatedAt)
    .maybeSingle();
  if (error !== null) return 'unavailable';
  return data === null ? 'conflict' : checkContactName(data, edit.field, edit.value);
}
