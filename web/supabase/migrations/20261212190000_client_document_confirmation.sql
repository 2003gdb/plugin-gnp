-- Confirming twice after a lost response must return the same client. Cleanup and confirmation
-- serialize on each original, so an abandoned upload can never be removed from a saved record.
create schema crm_intake;
revoke all on schema crm_intake from public, anon, authenticated;

create table crm_intake.confirmations (
  agent_id uuid not null,
  request_id uuid not null,
  contact_id uuid not null,
  payload_hash bytea not null,
  primary key (agent_id, request_id),
  foreign key (agent_id, contact_id) references public.contacts (agent_id, id) on delete cascade
);
create index confirmations_contact_idx on crm_intake.confirmations (agent_id, contact_id);

-- Keep deletion markers after the Storage API returns. A still-valid signed upload can recreate
-- the same path for up to two hours. Once the token expires and the bytes are gone, drop the marker.
create table crm_intake.discarded_uploads (
  path text primary key,
  discarded_at timestamptz not null default now()
);
create index discarded_uploads_time_idx on crm_intake.discarded_uploads (discarded_at);

select cron.schedule('expire-crm-upload-markers', '24 3 * * *', $$
  delete from crm_intake.discarded_uploads d where d.discarded_at < now() - interval '1 day'
    and not exists (select 1 from storage.objects o where o.bucket_id = 'client-documents' and o.name = d.path)
$$);

-- Keep the existing intake transaction private and wrap it with original-file checks and replay.
alter function public.portfolio_create_client(uuid, uuid, jsonb) set schema crm_intake;
revoke all on function crm_intake.portfolio_create_client(uuid, uuid, jsonb) from public, anon, authenticated, service_role;

create function public.portfolio_create_client(p_agent uuid, p_actor uuid, p_input jsonb) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare
  request_id uuid := (p_input ->> 'request_id')::uuid;
  request_hash bytea;
  prior crm_intake.confirmations;
  client uuid;
  doc jsonb;
  path text;
  object_meta jsonb;
  policy jsonb;
begin
  if request_id is not null then
    perform pg_advisory_xact_lock(hashtextextended(p_agent::text || '/' || request_id::text, 0));
    request_hash := sha256(convert_to(p_input::text, 'UTF8'));
    select s.* into prior from crm_intake.confirmations s
      where s.agent_id = p_agent and s.request_id = (p_input ->> 'request_id')::uuid;
    if found then
      if prior.payload_hash <> request_hash then
        raise exception 'confirmation was already used' using errcode = 'CD409';
      end if;
      return prior.contact_id;
    end if;
  end if;

  for doc in select value from jsonb_array_elements(p_input -> 'documents') order by value ->> 'path' loop
    path := doc ->> 'path';
    perform pg_advisory_xact_lock(hashtextextended(path, 1));
    select o.metadata into object_meta from storage.objects o
      where o.bucket_id = 'client-documents' and o.name = path and o.created_at >= now() - interval '1 day';
    if path not like p_agent::text || '/%' or object_meta is null
      or object_meta ->> 'size' is distinct from doc ->> 'size'
      or object_meta ->> 'mimetype' is distinct from doc ->> 'mime'
      or exists (select from crm_intake.discarded_uploads d where d.path = doc ->> 'path') then
      raise exception 'file was not uploaded as declared' using errcode = 'CD404';
    end if;
  end loop;

  -- A second tab may open the same policy after the review. Serialize on its client and ask
  -- for a fresh review if the browser tried to insert a policy that is already in the record.
  if p_input ? 'existing_contact' then
    perform 1 from public.contacts c where c.agent_id = p_agent and c.id = (p_input ->> 'existing_contact')::uuid for update;
    for policy in select value from jsonb_array_elements(p_input -> 'policies') loop
      if not policy ? 'existing_policy' and nullif(trim(policy ->> 'policy_number'), '') is not null
        and exists (select from public.policies p join public.policy_people pp on pp.policy_id = p.id
          and pp.agent_id = p.agent_id where p.agent_id = p_agent and pp.role = 'contratante'
          and pp.contact_id = (p_input ->> 'existing_contact')::uuid
          and lower(trim(p.insurer)) = lower(trim(policy ->> 'insurer'))
          and lower(trim(p.policy_number)) = lower(trim(policy ->> 'policy_number'))) then
        raise exception 'policy now exists on this client' using errcode = '40001';
      end if;
    end loop;
  end if;

  client := crm_intake.portfolio_create_client(p_agent, p_actor, p_input);
  if request_id is not null then
    insert into crm_intake.confirmations values (p_agent, request_id, client, request_hash);
  end if;
  return client;
end $$;

-- A cleanup request may only discard the caller's own explicit paths. A preparation request
-- passes no paths and reaps up to 20 expired, unattached files across the private bucket.
create function public.claim_discarded_client_uploads(p_agent uuid, p_paths text[]) returns text[]
  language plpgsql security definer set search_path = ''
as $$
declare
  candidate text;
  claimed text[] := '{}';
begin
  for candidate in
    select to_remove.name from (
      select o.name from storage.objects o where o.bucket_id = 'client-documents'
        and case when cardinality(p_paths) = 0 then o.created_at < now() - interval '1 day'
          else o.name = any(p_paths) and o.name like p_agent::text || '/%' end
        and not exists (select 1 from public.client_documents d where d.storage_path = o.name)
      order by o.created_at, o.name limit 20
    ) to_remove order by to_remove.name
  loop
    perform pg_advisory_xact_lock(hashtextextended(candidate, 1));
    if not exists (select from public.client_documents d where d.storage_path = candidate) then
      insert into crm_intake.discarded_uploads(path) values (candidate) on conflict do nothing;
      claimed := array_append(claimed, candidate);
    end if;
  end loop;
  return claimed;
end $$;

revoke all on function public.portfolio_create_client(uuid, uuid, jsonb),
  public.claim_discarded_client_uploads(uuid, text[]) from public, anon, authenticated;
grant execute on function public.portfolio_create_client(uuid, uuid, jsonb),
  public.claim_discarded_client_uploads(uuid, text[]) to service_role;

-- A vehicle merge formerly moved policies, but ON DELETE SET NULL would detach the originals.
alter function public.merge_vehicles(uuid, uuid, uuid, uuid, jsonb) set schema crm_intake;
revoke all on function crm_intake.merge_vehicles(uuid, uuid, uuid, uuid, jsonb)
  from public, anon, authenticated, service_role;
create function public.merge_vehicles(
  p_agent uuid, p_actor uuid, p_keep_id uuid, p_drop_id uuid, p_overrides jsonb default '{}'::jsonb
) returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  vehicle_version text;
begin
  perform set_config('app.actor', p_actor::text, true);
  perform 1 from public.vehicles where agent_id = p_agent and id in (p_keep_id, p_drop_id)
    order by id for update;
  select case when p_overrides ? 'version' then nullif(trim(p_overrides ->> 'version'), '')
    else coalesce(k.version, d.version) end into vehicle_version
    from public.vehicles k, public.vehicles d where k.agent_id = p_agent and d.agent_id = p_agent
    and k.id = p_keep_id and d.id = p_drop_id;
  if not found then raise exception 'vehicle not found' using errcode = '22023'; end if;
  update public.vehicles set version = vehicle_version
    where id = p_keep_id and version is distinct from vehicle_version;
  update public.client_documents set vehicle_id = p_keep_id
    where agent_id = p_agent and vehicle_id = p_drop_id;
  return crm_intake.merge_vehicles(p_agent, p_actor, p_keep_id, p_drop_id, p_overrides);
end $$;
revoke all on function public.merge_vehicles(uuid, uuid, uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.merge_vehicles(uuid, uuid, uuid, uuid, jsonb) to service_role;
