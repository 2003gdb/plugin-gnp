-- Atomic duplicate-vehicle merge RPC (2026-12-11).
-- Keeps one vehicle record, applies chosen field overrides (filling missing fields from the dropped
-- vehicle), repoints all linked policies to the surviving vehicle, audits the merge, and removes
-- the duplicate row. Strict agent isolation; service_role execute only.

create function public.merge_vehicles(
  p_agent uuid,
  p_actor uuid,
  p_keep_id uuid,
  p_drop_id uuid,
  p_overrides jsonb default '{}'::jsonb
) returns jsonb
  language plpgsql security definer set search_path = ''
as $$
declare
  v_keep public.vehicles;
  v_drop public.vehicles;
  v_ov jsonb := coalesce(p_overrides, '{}'::jsonb);
  v_moved_policies integer := 0;
begin
  perform set_config('app.actor', p_actor::text, true);

  if p_keep_id is null or p_drop_id is null or p_keep_id = p_drop_id then
    raise exception 'invalid vehicle pair' using errcode = '22023';
  end if;

  -- Lock both rows in deterministic id order to avoid deadlocks.
  perform 1 from public.vehicles
  where agent_id = p_agent and id in (p_keep_id, p_drop_id)
  order by id
  for update;

  select * into v_keep from public.vehicles where agent_id = p_agent and id = p_keep_id;
  select * into v_drop from public.vehicles where agent_id = p_agent and id = p_drop_id;

  if v_keep.id is null or v_drop.id is null then
    raise exception 'vehicle not found' using errcode = '22023';
  end if;

  update public.vehicles
  set
    contact_id = coalesce(v_keep.contact_id, v_drop.contact_id),
    vin = case
      when v_ov ? 'vin' then nullif(trim(v_ov->>'vin'), '')
      else coalesce(v_keep.vin, v_drop.vin)
    end,
    plates = case
      when v_ov ? 'plates' then nullif(trim(v_ov->>'plates'), '')
      else coalesce(v_keep.plates, v_drop.plates)
    end,
    engine_number = case
      when v_ov ? 'engine_number' then nullif(trim(v_ov->>'engine_number'), '')
      else coalesce(v_keep.engine_number, v_drop.engine_number)
    end,
    brand = case
      when v_ov ? 'brand' then nullif(trim(v_ov->>'brand'), '')
      else coalesce(v_keep.brand, v_drop.brand)
    end,
    sub_brand = case
      when v_ov ? 'sub_brand' then nullif(trim(v_ov->>'sub_brand'), '')
      else coalesce(v_keep.sub_brand, v_drop.sub_brand)
    end,
    description = case
      when v_ov ? 'description' then nullif(trim(v_ov->>'description'), '')
      else coalesce(v_keep.description, v_drop.description)
    end,
    model_year = case
      when v_ov ? 'model_year' then nullif(trim(v_ov->>'model_year'), '')::smallint
      else coalesce(v_keep.model_year, v_drop.model_year)
    end,
    vehicle_type = case
      when v_ov ? 'vehicle_type' then nullif(trim(v_ov->>'vehicle_type'), '')
      else coalesce(v_keep.vehicle_type, v_drop.vehicle_type)
    end,
    origin = case
      when v_ov ? 'origin' and nullif(trim(v_ov->>'origin'), '') is not null then trim(v_ov->>'origin')
      else coalesce(v_keep.origin, v_drop.origin, 'residentes')
    end,
    use = case
      when v_ov ? 'use' then nullif(trim(v_ov->>'use'), '')
      else coalesce(v_keep.use, v_drop.use)
    end,
    circulation_state = case
      when v_ov ? 'circulation_state' then nullif(trim(v_ov->>'circulation_state'), '')
      else coalesce(v_keep.circulation_state, v_drop.circulation_state)
    end,
    gnp_catalog_key = case
      when v_ov ? 'gnp_catalog_key' then nullif(trim(v_ov->>'gnp_catalog_key'), '')
      else coalesce(v_keep.gnp_catalog_key, v_drop.gnp_catalog_key)
    end,
    extra = coalesce(v_drop.extra, '{}'::jsonb) || coalesce(v_keep.extra, '{}'::jsonb),
    updated_at = now()
  where agent_id = p_agent and id = p_keep_id;

  update public.policies
  set vehicle_id = p_keep_id,
      updated_at = now()
  where agent_id = p_agent
    and vehicle_id = p_drop_id;
  get diagnostics v_moved_policies = row_count;

  insert into public.field_changes (agent_id, entity, entity_id, field, old_value, new_value, changed_by)
  values (
    p_agent,
    'vehicle',
    p_keep_id,
    'merged_from',
    jsonb_build_object('id', v_drop.id, 'vin', v_drop.vin, 'plates', v_drop.plates),
    jsonb_build_object('id', p_keep_id),
    p_actor
  );

  delete from public.vehicles
  where agent_id = p_agent and id = p_drop_id;

  return jsonb_build_object(
    'ok', true,
    'keep_id', p_keep_id,
    'drop_id', p_drop_id,
    'moved_policies', v_moved_policies
  );
end $$;

revoke execute on function
  public.merge_vehicles(uuid, uuid, uuid, uuid, jsonb)
  from public, anon, authenticated;

grant execute on function
  public.merge_vehicles(uuid, uuid, uuid, uuid, jsonb)
  to service_role;
