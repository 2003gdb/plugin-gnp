-- The admin "ver como" reads the engine's portal views (cases, settings, case files) exactly as the agent
-- would: same views, same columns, same filters. The portal normally reads them with the agent's own
-- token, which an admin never holds. This function, callable only with the service key, sets the
-- agent's claims for its own transaction and reads one page of one view, always filtered to that agent.
-- Read only: nothing here can capture data or send an action to the engine.
create function public.admin_portal_read(p_tenant uuid, p_view text, p_conversation uuid,
  p_action uuid, p_offset integer) returns jsonb
  language plpgsql security definer set search_path = ''
as $$
declare
  v_order text := case p_view
    when 'conversation_status' then 'conversation_id'
    when 'agent_settings' then 'tenant_id'
    when 'legacy_contact_cases' then 'conversation_id'
    when 'case_subjects' then 'subject_id'
    when 'case_file_facts' then 'fact_id'
    when 'case_file_fact_versions' then 'fact_id, version'
    when 'conversation_pending' then 'position, profile_id'
    when 'agent_notices' then 'notice_id'
    when 'conversation_messages' then 'created_at, message_id'
    when 'portal_actions' then 'created_at, action_id'
  end;
  v_where text := 'v.tenant_id = $1';
  v_rows jsonb;
begin
  if v_order is null then raise exception 'unknown view %', p_view; end if;
  if p_tenant is null or p_offset is null or p_offset < 0 then raise exception 'invalid read'; end if;
  if p_conversation is not null then v_where := v_where || ' and v.conversation_id = $2'; end if;
  if p_action is not null then v_where := v_where || ' and v.action_id = $3'; end if;
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', p_tenant, 'role', 'authenticated', 'aal', 'aal2',
    'tenant_id', p_tenant, 'app_role', 'agent_owner')::text, true);
  execute format(
    'select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from (
       select * from portal_api.%I v where %s order by %s limit 200 offset $4) t',
    p_view, v_where, v_order)
  using p_tenant, p_conversation, p_action, p_offset into v_rows;
  return v_rows;
end $$;
revoke execute on function public.admin_portal_read(uuid, text, uuid, uuid, integer)
  from public, anon, authenticated;
grant execute on function public.admin_portal_read(uuid, text, uuid, uuid, integer) to service_role;
