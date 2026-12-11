import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';

type Functions = Database['public']['Functions'];
interface NullableKeys {
  set_group: 'p_main';
  portfolio_add: 'p_vehicle';
  admin_portal_read: 'p_conversation' | 'p_action';
  toggle_client_followup: 'p_policy_id' | 'p_note';
  set_client_followup_status: 'p_policy_id' | 'p_note';
}
export type NullableRpcName = keyof NullableKeys;
export type NullableRpcArgs<Name extends NullableRpcName> = {
  [Key in keyof Functions[Name]['Args']]: Key extends NullableKeys[Name]
    ? Functions[Name]['Args'][Key] | null
    : Functions[Name]['Args'][Key];
};

/**
 * PostgreSQL accepts NULL for these existing arguments; pg-meta does not encode argument nullability.
 * Keep real generated types untouched and adapt only these keys, with the original SDK builder.
 * Omitting them would break Carlos's existing functions, whose arguments have no defaults.
 */
export function nullableRpc<Name extends NullableRpcName>(
  client: SupabaseClient<Database>,
  name: Name,
  args: NullableRpcArgs<Name>,
): ReturnType<typeof client.rpc<Name, Functions[Name]['Args']>> {
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- ADR 0026: only the documented SQL-NULL argument boundary; never a client, RPC function or return-type cast.
  return client.rpc(name, args as Functions[Name]['Args']);
}
