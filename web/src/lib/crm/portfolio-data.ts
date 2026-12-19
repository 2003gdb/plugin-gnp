import 'server-only';

// Reads one person's portfolio. The caller passes a client already scoped to the agent: the signed-in
// agent's own client (RLS) or the admin client for "ver como"; every query also filters by agent.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { logger } from '@/platform/logger';
import { mexicoToday } from './carrier-status';
import { isDocumentKind } from './client-documents';
import {
  currentInsurer,
  type ClientDocumentView,
  type GroupView,
  type PersonView,
  type Portfolio,
  type PolicyView,
  type VehicleView,
} from './portfolio-types';

type Db = SupabaseClient<Database>;

function must<T>(res: { data: T | null; error: unknown }, what: string): T {
  if (res.error !== null && res.error !== undefined) {
    logger.error('portfolio_read_failed', { what, error: res.error });
    throw new Error('No se pudo cargar la cartera de este cliente.');
  }
  if (res.data === null) throw new Error('No se pudo cargar la cartera de este cliente.');
  return res.data;
}

type PolicyRow = Omit<PolicyView, 'people'>;
interface Role {
  policy_id: string;
  contact_id: string;
  role: string;
}
const NO_ID = '00000000-0000-0000-0000-000000000000';

const FAMILY_COLUMNS =
  'id, name, updated_at, relationship, age, birth_date, gender, person_type, curp, first_names, phone, drives, other_insurance, other_insurer, direct_contact, economic_dependent';

/** For each person, the insurer of a current policy they are on (any role), or null. */
async function readFamilyPolicies(
  db: Db,
  agentId: string,
  ids: string[],
): Promise<Map<string, string | null>> {
  const links = must(
    await db
      .from('policy_people')
      .select('contact_id, policy_id')
      .eq('agent_id', agentId)
      .in('contact_id', ids),
    'family links',
  );
  const policyIds = [...new Set(links.map((l) => l.policy_id))];
  const policies =
    policyIds.length === 0
      ? []
      : must(
          await db
            .from('policies')
            .select('id, insurer, end_on, cancelled')
            .eq('agent_id', agentId)
            .in('id', policyIds),
          'family policies',
        );
  const byId = new Map(policies.map((p) => [p.id, p]));
  const today = mexicoToday();
  return new Map(
    ids.map((id) => [
      id,
      currentInsurer(
        links.filter((l) => l.contact_id === id).flatMap((l) => byId.get(l.policy_id) ?? []),
        today,
      ),
    ]),
  );
}

async function readGroup(db: Db, agentId: string, person: PersonView): Promise<GroupView> {
  const mainId = person.group_main_id ?? person.id;
  const [mainRes, membersRes] = await Promise.all([
    person.group_main_id === null
      ? Promise.resolve({ data: null, error: null })
      : db
          .from('contacts')
          .select(FAMILY_COLUMNS)
          .eq('agent_id', agentId)
          .eq('id', person.group_main_id)
          .maybeSingle(),
    db
      .from('contacts')
      .select(FAMILY_COLUMNS)
      .eq('agent_id', agentId)
      .eq('group_main_id', mainId)
      .order('name'),
  ]);
  const main = person.group_main_id === null ? null : (mainRes.data ?? null);
  const others = must(membersRes, 'members').filter((m) => m.id !== person.id);
  const policy = await readFamilyPolicies(db, agentId, [
    ...(main === null ? [] : [main.id]),
    ...others.map((m) => m.id),
  ]);
  const withPolicy = <T extends { id: string }>(m: T) => ({
    ...m,
    policy: policy.get(m.id) ?? null,
  });
  return { main: main === null ? null : withPolicy(main), members: others.map(withPolicy) };
}

/** The policies these people are on, newest first, with everyone's role on each. */
async function readPolicies(
  db: Db,
  agentId: string,
  peopleIds: string[],
): Promise<{ rows: PolicyRow[]; roles: Role[] }> {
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
  return { rows: must(policiesRes, 'policies'), roles: must(rolesRes, 'roles') };
}

/** The cars on those policies plus the cars these people own without a policy. */
async function readVehicles(
  db: Db,
  agentId: string,
  { rows, peopleIds }: { rows: PolicyRow[]; peopleIds: string[] },
): Promise<VehicleView[]> {
  const ids = [...new Set(rows.flatMap((p) => (p.vehicle_id === null ? [] : [p.vehicle_id])))];
  const res = await db
    .from('vehicles')
    .select('*')
    .eq('agent_id', agentId)
    .or(
      `id.in.(${ids.length === 0 ? NO_ID : ids.join(',')}),contact_id.in.(${peopleIds.join(',')})`,
    );
  return must(res, 'vehicles');
}

async function readPeopleInfo(
  db: Db,
  agentId: string,
  roles: Role[],
): Promise<Map<string, { name: string; gender: string | null }>> {
  const res = await db
    .from('contacts')
    .select('id, name, gender')
    .eq('agent_id', agentId)
    .in('id', [...new Set(roles.map((r) => r.contact_id))]);
  return new Map(must(res, 'names').map((n) => [n.id, { name: n.name, gender: n.gender ?? null }]));
}

async function readChanges(db: Db, agentId: string, ids: string[]): Promise<Portfolio['changes']> {
  const res = await db
    .from('field_changes')
    .select('entity, entity_id, field, old_value, new_value, changed_by, changed_at')
    .eq('agent_id', agentId)
    .in('entity_id', ids)
    .order('changed_at', { ascending: false })
    .limit(40);
  return must(res, 'changes');
}

async function readDocuments(
  db: Db,
  agentId: string,
  contactId: string,
): Promise<ClientDocumentView[]> {
  const res = await db
    .from('client_documents')
    .select('id, contact_id, vehicle_id, policy_id, kind, file_name, mime_type, size_bytes, created_at')
    .eq('agent_id', agentId)
    .eq('contact_id', contactId)
    .order('created_at', { ascending: false })
    .limit(100);
  const docs: ClientDocumentView[] = [];
  for (const row of must(res, 'documents')) {
    if (isDocumentKind(row.kind)) docs.push({ ...row, kind: row.kind });
  }
  return docs;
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
  const group = await readGroup(db, agentId, person);
  // The main person sees the whole group's policies; a member sees their own.
  const peopleIds =
    person.group_main_id === null ? [person.id, ...group.members.map((m) => m.id)] : [person.id];
  const { rows, roles } = await readPolicies(db, agentId, peopleIds);
  const [vehicles, peopleInfo, documents] = await Promise.all([
    readVehicles(db, agentId, { rows, peopleIds }),
    readPeopleInfo(db, agentId, roles),
    readDocuments(db, agentId, person.id),
  ]);
  const policies: PolicyView[] = rows.map((p) => ({
    ...p,
    people: roles
      .filter((r) => r.policy_id === p.id)
      .map((r) => {
        const info = peopleInfo.get(r.contact_id);
        return {
          contact_id: r.contact_id,
          role: r.role,
          name: info?.name ?? '',
          gender: info?.gender ?? null,
        };
      }),
  }));
  const changes = await readChanges(db, agentId, [
    person.id,
    ...vehicles.map((v) => v.id),
    ...rows.map((p) => p.id),
  ]);
  return { person, group, vehicles, policies, changes, documents };
}
