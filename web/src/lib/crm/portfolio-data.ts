import 'server-only';

// Reads one person's portfolio. The caller passes a client already scoped to the agent: the signed-in
// agent's own client (RLS) or the admin client for "ver como"; every query also filters by agent.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { logger } from '@/platform/logger';
import type { Portfolio, PolicyView } from './portfolio-types';

type Db = SupabaseClient<Database>;

function must<T>(res: { data: T | null; error: unknown }, what: string): T {
  if (res.error !== null && res.error !== undefined) {
    logger.error('portfolio_read_failed', { what, error: res.error });
    throw new Error('No se pudo cargar la cartera de este cliente.');
  }
  if (res.data === null) throw new Error('No se pudo cargar la cartera de este cliente.');
  return res.data;
}

export async function loadPortfolio(
  db: Db,
  agentId: string,
  contactId: string,
): Promise<Portfolio | null> {
  const personRes = await db
    .from('contacts')
    .select('*')
    .eq('agent_id', agentId)
    .eq('id', contactId)
    .maybeSingle();
  if (personRes.error === null && personRes.data === null) return null;
  const person = must(personRes, 'person');
  const mainId = person.group_main_id ?? person.id;
  const [mainRes, membersRes] = await Promise.all([
    person.group_main_id === null
      ? Promise.resolve({ data: null, error: null })
      : db
          .from('contacts')
          .select('id, name')
          .eq('agent_id', agentId)
          .eq('id', person.group_main_id)
          .maybeSingle(),
    db
      .from('contacts')
      .select('id, name')
      .eq('agent_id', agentId)
      .eq('group_main_id', mainId)
      .order('name'),
  ]);
  const members = must(membersRes, 'members').filter((m) => m.id !== person.id);
  const isMain = person.group_main_id === null;
  // The main person sees the whole group's policies; a member sees their own.
  const peopleIds = isMain ? [person.id, ...members.map((m) => m.id)] : [person.id];
  const links = must(
    await db
      .from('policy_people')
      .select('policy_id')
      .eq('agent_id', agentId)
      .in('contact_id', peopleIds),
    'links',
  );
  const policyIds = [...new Set(links.map((l) => l.policy_id))];
  const [policiesRes, rolesRes] = await Promise.all([
    db
      .from('policies')
      .select('*')
      .eq('agent_id', agentId)
      .in('id', policyIds)
      .order('end_on', { ascending: false, nullsFirst: false }),
    db
      .from('policy_people')
      .select('policy_id, contact_id, role')
      .eq('agent_id', agentId)
      .in('policy_id', policyIds),
  ]);
  const policiesRows = must(policiesRes, 'policies');
  const roles = must(rolesRes, 'roles');
  const vehicleIds = [
    ...new Set(policiesRows.flatMap((p) => (p.vehicle_id === null ? [] : [p.vehicle_id]))),
  ];
  const [vehiclesRes, namesRes] = await Promise.all([
    db
      .from('vehicles')
      .select('*')
      .eq('agent_id', agentId)
      .or(
        `id.in.(${vehicleIds.length === 0 ? '00000000-0000-0000-0000-000000000000' : vehicleIds.join(',')}),contact_id.in.(${peopleIds.join(',')})`,
      ),
    db
      .from('contacts')
      .select('id, name')
      .eq('agent_id', agentId)
      .in('id', [...new Set(roles.map((r) => r.contact_id))]),
  ]);
  const vehicles = must(vehiclesRes, 'vehicles');
  const names = new Map(must(namesRes, 'names').map((n) => [n.id, n.name]));
  const policies: PolicyView[] = policiesRows.map((p) => ({
    ...p,
    people: roles
      .filter((r) => r.policy_id === p.id)
      .map((r) => ({
        contact_id: r.contact_id,
        role: r.role,
        name: names.get(r.contact_id) ?? '',
      })),
  }));
  const changes = must(
    await db
      .from('field_changes')
      .select('entity, entity_id, field, old_value, new_value, changed_by, changed_at')
      .eq('agent_id', agentId)
      .in('entity_id', [person.id, ...vehicles.map((v) => v.id), ...policyIds])
      .order('changed_at', { ascending: false })
      .limit(40),
    'changes',
  );
  return {
    person,
    group: { main: isMain ? null : (mainRes.data ?? null), members },
    vehicles,
    policies,
    changes,
  };
}
