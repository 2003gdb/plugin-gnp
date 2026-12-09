-- A report selection is one transaction. The per-file RPC serializes by agent and
-- reports which files already existed, including duplicates within this batch.
create function public.apply_carrier_upload_batch(p_agent uuid, p_actor uuid, p_files jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  file_payload jsonb;
  observations jsonb;
  results jsonb := '[]'::jsonb;
begin
  if jsonb_typeof(p_files) is distinct from 'array' then
    raise exception 'Invalid upload batch' using errcode = '22023';
  end if;
  if jsonb_array_length(p_files) not between 1 and 20 then
    raise exception 'Invalid upload batch size' using errcode = '22023';
  end if;
  for file_payload in select value from jsonb_array_elements(p_files) loop
    observations := coalesce(file_payload -> 'observations', case
      when file_payload ->> 'report_kind' = 'renewals' then file_payload -> 'renewals'
      else file_payload -> 'receipts' end);
    if jsonb_typeof(observations) is distinct from 'array' then
      raise exception 'Invalid observation list' using errcode = '22023';
    end if;
    if jsonb_array_length(observations) not between 1 and 50000 then
      raise exception 'Invalid observation count' using errcode = '22023';
    end if;
    results := results || jsonb_build_array(public.apply_carrier_upload(p_agent, p_actor, file_payload));
  end loop;
  return results;
end;
$$;

revoke all on function public.apply_carrier_upload_batch(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.apply_carrier_upload_batch(uuid, uuid, jsonb) to service_role;
