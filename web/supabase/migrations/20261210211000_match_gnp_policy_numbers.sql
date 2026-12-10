-- GNP pads the policy number in its exports. Keep the stored number and compare its key.
create function public.gnp_policy_number_key(number text) returns text
language sql immutable strict set search_path = '' as $$
  select case when btrim(number) ~ '^[0-9]+$'
    then coalesce(nullif(ltrim(btrim(number), '0'), ''), '0')
    else number
  end;
$$;

create index policies_gnp_number_key_idx
  on public.policies (agent_id, public.gnp_policy_number_key(policy_number))
  where lower(btrim(insurer)) = 'gnp';

-- Update the current definitions in place to preserve existing upload behavior and grants.
do $$
declare
  definition text;
  operand text;
  predicate text;
begin
  definition := pg_get_functiondef('public.stage_gnp_carrier_upload_batch(uuid,uuid,jsonb)'::regprocedure);
  predicate := 'p.policy_number = references_to_review.policy_number';
  if strpos(definition, predicate) = 0 then
    raise exception 'Unexpected GNP staging matcher';
  end if;
  execute replace(definition, predicate,
    'public.gnp_policy_number_key(p.policy_number) = public.gnp_policy_number_key(references_to_review.policy_number)');

  definition := pg_get_functiondef('public.apply_carrier_upload(uuid,uuid,jsonb)'::regprocedure);
  foreach operand in array array['v_pol.policy_number', 'v_prev_policy_number',
    'v_ren.policy_number', 'v_ren.renewed_policy_number'] loop
    predicate := 'p.policy_number = ' || operand;
    if strpos(definition, predicate) = 0 then
      raise exception 'Unexpected carrier upload matcher: %', operand;
    end if;
    definition := replace(definition, predicate, format(
      '(case when v_carrier = ''gnp'' then public.gnp_policy_number_key(p.policy_number) = public.gnp_policy_number_key(%1$s)
        else p.policy_number = %1$s end)', operand));
  end loop;
  execute definition;
end;
$$;
