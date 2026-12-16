-- SQL tests for apply_carrier_upload / rollback_carrier_upload (multi-carrier import).
-- Local DB only, synthetic data, all inside one transaction that is rolled back.
-- Run: docker exec -i supabase_db_plugin-gnp psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
--        < web/supabase/tests/multi_carrier_import.test.sql
begin;

create temp table t (agent uuid);
insert into t select gen_random_uuid();
insert into auth.users (id, email) select agent, 'sql-test-' || agent || '@example.invalid' from t;
insert into public.agents (id, name, email) select agent, 'SQL Test', 'sql-test@example.invalid' from t
  on conflict (id) do nothing;

-- Builds a payload for one file. p_rows goes under the list that matches the kind.
create function pg_temp.payload(p_carrier text, p_label text, p_kind text, p_sha text, p_rows jsonb)
returns jsonb language sql as $$
  select jsonb_build_object(
    'carrier', p_carrier, 'insurer_label', p_label, 'report_kind', p_kind,
    'source_report', 'test_report', 'file_name', 'f.csv',
    'file_sha256', repeat(p_sha, 64), 'header_signature', 'sig', 'detection_mode', 'exact',
    'source_as_of', (now() at time zone 'America/Mexico_City')::date,
    case p_kind when 'renewals' then 'renewals'
                when 'policy_cancellations' then 'policy_cancellations'
                when 'issued_policies' then 'issued_policies'
                else 'receipts' end, p_rows);
$$;

create function pg_temp.receipt(p_policy text, p_folio text, p_name text) returns jsonb
language sql as $$
  select jsonb_build_object('policy_number', p_policy, 'external_folio', p_folio, 'client_name', p_name,
    'amount_centavos', 10000, 'channel', 'unknown', 'source_row_number', 1, 'extra', '{"k":1}'::jsonb);
$$;

-- 1. same file twice ----------------------------------------------------------------------------------
do $$
declare a uuid := (select agent from t); r1 jsonb; r2 jsonb; n int;
begin
  r1 := public.apply_carrier_upload(a, a, pg_temp.payload('gnp', 'GNP', 'pending_receipts', '1',
    jsonb_build_array(pg_temp.receipt('900000001', 'F1', 'ANA UNO'))));
  r2 := public.apply_carrier_upload(a, a, pg_temp.payload('gnp', 'GNP', 'pending_receipts', '1',
    jsonb_build_array(pg_temp.receipt('900000001', 'F1', 'ANA UNO'))));
  assert (r1 ->> 'already_imported')::boolean = false, 'first import should be new';
  assert (r1 -> 'counts' ->> 'observations')::int = 1 and (r1 -> 'counts' ->> 'new_policies')::int = 1, 'first counts';
  assert (r2 ->> 'already_imported')::boolean = true, 'second import should be already_imported';
  assert r2 ->> 'upload_id' = r1 ->> 'upload_id', 'same upload id';
  select count(*) into n from public.carrier_uploads where agent_id = a;
  assert n = 1, 'one upload row, got ' || n;
  select count(*) into n from public.carrier_receipt_observations where agent_id = a;
  assert n = 1, 'one observation, got ' || n;
  assert (select source_report from public.carrier_uploads where agent_id = a) = 'test_report', 'source_report stored';
  assert (select extra ->> 'k' from public.carrier_receipt_observations where agent_id = a) = '1', 'extra stored';
  raise notice 'PASS 1 same file twice';
end $$;

-- 2. unknown report_kind ------------------------------------------------------------------------------
do $$
declare a uuid := (select agent from t); n_before int; failed boolean := false;
begin
  select count(*) into n_before from public.carrier_uploads where agent_id = a;
  begin
    perform public.apply_carrier_upload(a, a, pg_temp.payload('gnp', 'GNP', 'bogus_kind', '2', '[]'::jsonb));
  exception when sqlstate '22023' then failed := true;
  end;
  assert failed, 'unknown report_kind must raise 22023';
  assert (select count(*) from public.carrier_uploads where agent_id = a) = n_before, 'no upload row for bad kind';
  raise notice 'PASS 2 unknown report_kind';
end $$;

-- 3. Qualitas vs Quálitas -------------------------------------------------------------------------------
do $$
declare a uuid := (select agent from t); r jsonb;
begin
  insert into public.policies (agent_id, insurer, policy_number) values (a, 'Quálitas', 'Q-1');
  r := public.apply_carrier_upload(a, a, pg_temp.payload('qualitas', 'Qualitas', 'pending_receipts', '3',
    jsonb_build_array(pg_temp.receipt('Q-1', 'QF1', 'BETO DOS'))));
  assert (r -> 'counts' ->> 'new_policies')::int = 0, 'no new policy for Qualitas label';
  assert (select count(*) from public.policies where agent_id = a and policy_number = 'Q-1') = 1, 'one Q-1 policy';
  raise notice 'PASS 3 Qualitas label matches Quálitas policy';
end $$;

-- 4. GNP leading zeros ----------------------------------------------------------------------------------
do $$
declare a uuid := (select agent from t); r jsonb;
begin
  insert into public.policies (agent_id, insurer, policy_number) values (a, 'GNP', '123456789');
  r := public.apply_carrier_upload(a, a, pg_temp.payload('gnp', 'GNP', 'pending_receipts', '4',
    jsonb_build_array(pg_temp.receipt('000123456789', 'F4', 'CARLA TRES'))));
  assert (r -> 'counts' ->> 'new_policies')::int = 0, 'padded number must match stored number';
  assert (select count(*) from public.policies where agent_id = a and public.policy_number_key(policy_number) = '123456789') = 1,
    'one policy for key 123456789';
  raise notice 'PASS 4 GNP leading zeros';
end $$;

-- 5. policy_cancellations -------------------------------------------------------------------------------
do $$
declare a uuid := (select agent from t); before_hash text; after_hash text; r jsonb; n_contacts int;
begin
  select md5(string_agg(p::text, '|' order by p.id)) into before_hash from public.policies p where p.agent_id = a;
  select count(*) into n_contacts from public.contacts where agent_id = a;
  r := public.apply_carrier_upload(a, a, pg_temp.payload('qualitas', 'Quálitas', 'policy_cancellations', '5',
    jsonb_build_array(jsonb_build_object('policy_number', 'Q-1', 'client_name', 'BETO DOS',
      'client_name_key', 'BETO DOS', 'cancelled_on', '2026-12-01', 'cause_code', 'CANC.AFP',
      'cause_text', 'Falta de pago', 'premium_centavos', -123456, 'currency', 'MXN',
      'payment_frequency', 'M', 'source_row_number', 17, 'extra', '{"endorsement":"000123"}'::jsonb))));
  select md5(string_agg(p::text, '|' order by p.id)) into after_hash from public.policies p where p.agent_id = a;
  assert (r -> 'counts' ->> 'observations')::int = 1, 'one cancellation observation';
  assert (select count(*) from public.carrier_policy_observations where agent_id = a) = 1, 'row in carrier_policy_observations';
  assert before_hash = after_hash, 'policies must be unchanged';
  assert (select count(*) from public.contacts where agent_id = a) = n_contacts, 'contacts unchanged';
  assert (select extra ->> 'endorsement' from public.carrier_policy_observations where agent_id = a) = '000123', 'extra stored';
  raise notice 'PASS 5 policy_cancellations writes observations only';
end $$;

-- 6. rollback removes observations of all three kinds -----------------------------------------------------
do $$
declare a uuid := (select agent from t); r jsonb; up_ren uuid; up_can uuid; up_rec uuid;
begin
  r := public.apply_carrier_upload(a, a, pg_temp.payload('qualitas', 'Quálitas', 'renewals', '6',
    jsonb_build_array(jsonb_build_object('policy_number', 'Q-9', 'client_name', 'DANI CUATRO',
      'renewal_status', 'por_renovar', 'start_on', null, 'end_on', '2027-01-01',
      'channel', 'unknown', 'source_row_number', 2, 'raw_carrier_status', 'POR VENCER', 'extra', '{}'::jsonb))));
  up_ren := (r ->> 'upload_id')::uuid;
  assert (select start_on is null and raw_carrier_status = 'POR VENCER'
    from public.carrier_renewal_observations where upload_id = up_ren), 'renewal start_on null + raw status';
  up_rec := (select id from public.carrier_uploads where agent_id = a and report_kind = 'pending_receipts' and carrier = 'gnp' and file_sha256 = repeat('1', 64));
  up_can := (select id from public.carrier_uploads where agent_id = a and report_kind = 'policy_cancellations');
  perform public.rollback_carrier_upload(a, a, up_rec);
  perform public.rollback_carrier_upload(a, a, up_ren);
  perform public.rollback_carrier_upload(a, a, up_can);
  assert (select count(*) from public.carrier_receipt_observations where upload_id = up_rec) = 0, 'receipt obs removed';
  assert (select count(*) from public.carrier_renewal_observations where upload_id = up_ren) = 0, 'renewal obs removed';
  assert (select count(*) from public.carrier_policy_observations where upload_id = up_can) = 0, 'policy obs removed';
  assert (select count(*) from public.carrier_uploads where id in (up_rec, up_ren, up_can) and rolled_back_at is not null) = 3,
    'uploads marked rolled back';
  raise notice 'PASS 6 rollback removes observations of all three kinds';
end $$;

-- 7. U+FFFD names are not merged by name ------------------------------------------------------------------
do $$
declare a uuid := (select agent from t); r jsonb; bad text := 'JU' || chr(65533) || 'N PEREZ';
begin
  insert into public.contacts (agent_id, name) values (a, bad), (a, 'LUIS CINCO');
  -- control: a clean name matches the existing contact
  r := public.apply_carrier_upload(a, a, pg_temp.payload('gnp', 'GNP', 'pending_receipts', '7',
    jsonb_build_array(pg_temp.receipt('900000007', 'F7', 'luis  cinco'))));
  assert (r -> 'counts' ->> 'new_contacts')::int = 0, 'clean name merges into existing contact';
  -- broken name: same string as existing contact, must NOT merge
  r := public.apply_carrier_upload(a, a, pg_temp.payload('gnp', 'GNP', 'pending_receipts', '8',
    jsonb_build_array(pg_temp.receipt('900000008', 'F8', bad))));
  assert (r -> 'counts' ->> 'new_contacts')::int = 1, 'name with U+FFFD must create a new contact';
  assert (r -> 'counts' ->> 'new_policies')::int = 1, 'policy still created';
  assert (select count(*) from public.contacts where agent_id = a and name = bad) = 2, 'two contacts with the broken name';
  raise notice 'PASS 7 U+FFFD name not merged';
end $$;

-- 8. batch reads policy_cancellations list ----------------------------------------------------------------
do $$
declare a uuid := (select agent from t); r jsonb;
begin
  r := public.apply_carrier_upload_batch(a, a, jsonb_build_array(
    pg_temp.payload('qualitas', 'Quálitas', 'policy_cancellations', '9', jsonb_build_array(jsonb_build_object(
      'policy_number', 'Q-2', 'client_name', 'EVA SEIS', 'source_row_number', 3)))));
  assert (r -> 0 -> 'counts' ->> 'observations')::int = 1, 'batch applies cancellations';
  raise notice 'PASS 8 batch with policy_cancellations';
end $$;

-- 9-13. issued_policies --------------------------------------------------------------------------------
create function pg_temp.issued(p_policy text, p_endorsement text, p_name text, p_issued text, p_row int,
  p_premium bigint default 1000000) returns jsonb language sql as $$
  select jsonb_build_object('policy_number', p_policy, 'endorsement', p_endorsement, 'line', 'autos',
    'client_name', p_name, 'client_name_key', p_name, 'issued_on', p_issued, 'start_on', p_issued,
    'premium_centavos', p_premium, 'currency', 'MXN', 'source_row_number', p_row,
    'extra', '{"tipo_operacion":"Poliza","usuario":"MAESTRA"}'::jsonb);
$$;

-- 9. new policy from a base row; latest base row wins; endorsement-only policy gets name, number, line
do $$
declare a uuid := (select agent from t); r jsonb; pol record; n_contacts int;
begin
  select count(*) into n_contacts from public.contacts where agent_id = a;
  r := public.apply_carrier_upload(a, a, pg_temp.payload('qualitas', 'Quálitas', 'issued_policies', 'a',
    jsonb_build_array(
      pg_temp.issued('0100000001', '000000', 'FER NUEVE', '2026-11-01', 1, 500000),
      pg_temp.issued('0100000001', '000000', 'FER NUEVE', '2026-12-01', 2, 1245371),
      pg_temp.issued('0100000001', '000005', 'FER NUEVE', '2026-12-05', 3, 0),
      pg_temp.issued('0100000002', '000009', 'GIO DIEZ', '2026-12-05', 4))));
  assert (r -> 'counts' ->> 'observations')::int = 4, 'every row is an observation';
  assert (r -> 'counts' ->> 'new_policies')::int = 2, 'base policy plus endorsement-only policy';
  assert (r -> 'counts' ->> 'new_contacts')::int = 2, 'one contact each';
  assert (r -> 'counts' ->> 'updated_policies')::int = 0, 'nothing updated';
  select * into pol from public.policies where agent_id = a and public.policy_number_key(policy_number) = '100000001';
  assert pol.issued_on = '2026-12-01' and pol.start_on = '2026-12-01', 'latest base row dates';
  assert pol.total_premium = 12453.71 and pol.line = 'autos', 'premium and line';
  assert pol.end_on is null, 'end_on is never inferred';
  assert pol.source ->> 'carrier' = 'qualitas', 'source stored';
  assert (select count(*) from public.policy_people where policy_id = pol.id and role = 'contratante') = 1, 'contratante';
  select * into pol from public.policies where agent_id = a and policy_number = '0100000002';
  assert pol.line = 'autos', 'endorsement-only policy created with line';
  assert pol.issued_on is null and pol.start_on is null and pol.total_premium is null,
    'endorsement dates and premium not copied to the policy';
  assert exists (select 1 from public.policy_people pp join public.contacts c on c.id = pp.contact_id
    where pp.policy_id = pol.id and pp.role = 'contratante' and c.name = 'GIO DIEZ'), 'endorsement-only contratante';
  assert (select count(*) from public.contacts where agent_id = a) = n_contacts + 2, 'two contacts';
  assert (select count(*) from public.carrier_policy_observations o where o.agent_id = a
    and o.report_kind = 'issued_policies' and o.extra ->> 'endorsement' = '000005'
    and o.extra ->> 'usuario' = 'MAESTRA') = 1, 'endorsement observation with extra';
  raise notice 'PASS 9 issued: base row and endorsement-only policies created';
end $$;

-- 10. existing policy: only NULL fields are filled
do $$
declare a uuid := (select agent from t); r jsonb; pol record; pid uuid;
begin
  insert into public.policies (agent_id, insurer, policy_number, issued_on, total_premium)
  values (a, 'Quálitas', '0100000003', '2026-01-01', 999.00) returning id into pid;
  r := public.apply_carrier_upload(a, a, pg_temp.payload('qualitas', 'Quálitas', 'issued_policies', 'b',
    jsonb_build_array(pg_temp.issued('0100000003', '000000', 'HUGO ONCE', '2026-12-01', 1, 1245371))));
  assert (r -> 'counts' ->> 'updated_policies')::int = 1 and (r -> 'counts' ->> 'new_policies')::int = 0, 'updated, not new';
  select * into pol from public.policies where id = pid;
  assert pol.issued_on = '2026-01-01' and pol.total_premium = 999.00, 'existing values kept';
  assert pol.start_on = '2026-12-01' and pol.line = 'autos', 'empty fields filled';
  r := public.apply_carrier_upload(a, a, pg_temp.payload('qualitas', 'Quálitas', 'issued_policies', 'c',
    jsonb_build_array(pg_temp.issued('0100000003', '000000', 'HUGO ONCE', '2027-01-01', 1, 1))));
  assert (r -> 'counts' ->> 'updated_policies')::int = 0, 'nothing left to fill, not counted';
  raise notice 'PASS 10 issued: existing policy only null-filled';
end $$;

-- 11. endorsement rows never touch an existing policy
do $$
declare a uuid := (select agent from t); before_hash text; after_hash text; r jsonb;
begin
  insert into public.policies (agent_id, insurer, policy_number) values (a, 'Quálitas', '0100000004');
  select md5(string_agg(p::text, '|' order by p.id)) into before_hash from public.policies p where p.agent_id = a;
  r := public.apply_carrier_upload(a, a, pg_temp.payload('qualitas', 'Quálitas', 'issued_policies', 'd',
    jsonb_build_array(pg_temp.issued('0100000004', '000002', 'IVAN DOCE', '2026-12-01', 1))));
  select md5(string_agg(p::text, '|' order by p.id)) into after_hash from public.policies p where p.agent_id = a;
  assert before_hash = after_hash, 'policies unchanged by an endorsement row';
  assert (r -> 'counts' ->> 'observations')::int = 1 and (r -> 'counts' ->> 'updated_policies')::int = 0, 'observation only';
  raise notice 'PASS 11 issued: endorsement row is an observation only';
end $$;

-- 12. U+FFFD name creates its own contact; batch routes the issued list
do $$
declare a uuid := (select agent from t); r jsonb; bad text := 'JOS' || chr(65533) || ' TRECE';
begin
  insert into public.contacts (agent_id, name) values (a, bad);
  r := public.apply_carrier_upload_batch(a, a, jsonb_build_array(
    pg_temp.payload('qualitas', 'Quálitas', 'issued_policies', 'e',
      jsonb_build_array(pg_temp.issued('0100000005', '000000', bad, '2026-12-01', 1)))));
  assert (r -> 0 -> 'counts' ->> 'new_contacts')::int = 1, 'broken name not merged by name';
  assert (r -> 0 -> 'counts' ->> 'new_policies')::int = 1, 'policy created through the batch';
  raise notice 'PASS 12 issued: batch routing and U+FFFD name';
end $$;

-- 13. already_imported returns zero counts; rollback removes the created rows
do $$
declare a uuid := (select agent from t); r1 jsonb; r2 jsonb; rb jsonb; up uuid;
  rows jsonb := jsonb_build_array(pg_temp.issued('0100000006', '000000', 'KARLA CATORCE', '2026-12-01', 1),
    pg_temp.issued('0100000006', '000001', 'KARLA CATORCE', '2026-12-02', 2));
begin
  r1 := public.apply_carrier_upload(a, a, pg_temp.payload('qualitas', 'Quálitas', 'issued_policies', 'f', rows));
  r2 := public.apply_carrier_upload(a, a, pg_temp.payload('qualitas', 'Quálitas', 'issued_policies', 'f', rows));
  up := (r1 ->> 'upload_id')::uuid;
  assert (r2 ->> 'already_imported')::boolean and r2 ->> 'upload_id' = r1 ->> 'upload_id', 'already_imported, same upload';
  assert (r2 -> 'counts' ->> 'observations')::int = 0 and (r2 -> 'counts' ->> 'new_policies')::int = 0
    and (r2 -> 'counts' ->> 'new_contacts')::int = 0 and (r2 -> 'counts' ->> 'updated_policies')::int = 0, 'zero counts';
  rb := public.rollback_carrier_upload(a, a, up);
  assert (rb ->> 'deleted_policies')::int = 1 and (rb ->> 'deleted_contacts')::int = 1, 'created policy and contact removed';
  assert not exists (select 1 from public.policies where agent_id = a and policy_number = '0100000006'), 'policy gone';
  assert not exists (select 1 from public.contacts where agent_id = a and name = 'KARLA CATORCE'), 'contact gone';
  assert (select count(*) from public.carrier_policy_observations where upload_id = up) = 0, 'observations gone';
  raise notice 'PASS 13 issued: already_imported and rollback';
end $$;

-- A dated snapshot cannot be replaced by an older export, even if the upload arrives last.
-- Exact retries stay idempotent and historical paid reports keep the payment's own date.
do $$
declare
  a uuid := (select agent from t);
  today date := (now() at time zone 'America/Mexico_City')::date;
  rows jsonb := jsonb_build_array(pg_temp.receipt('900000071', 'DATE-1', 'FECHA PRUEBA'));
  fresh jsonb := pg_temp.payload('gnp', 'GNP', 'pending_receipts', 'e', rows);
  old jsonb := pg_temp.payload('gnp', 'GNP', 'pending_receipts', 'f', rows)
    || jsonb_build_object('source_as_of', today - 10);
  rejected text;
  result jsonb;
begin
  result := public.apply_carrier_upload(a, a, fresh);
  assert not (result ->> 'already_imported')::boolean;
  begin
    perform public.apply_carrier_upload_batch(a, a, jsonb_build_array(old));
  exception when raise_exception then
    rejected := sqlerrm;
  end;
  assert rejected = 'report_date_older', 'older snapshot must be rejected';
  assert not exists (
    select 1 from public.carrier_uploads where agent_id = a and report_kind = 'pending_receipts'
      and file_sha256 = repeat('f', 64)
  ), 'rejected snapshots leave no ledger entry';
  assert (select source_as_of from public.carrier_uploads where id = (result ->> 'upload_id')::uuid) = today;

  rejected := null;
  begin
    perform public.apply_carrier_upload(a, a, old - 'source_as_of');
  exception when raise_exception then
    rejected := sqlerrm;
  end;
  assert rejected = 'report_date_required', 'recognized files without a cutoff need an explicit day';

  rejected := null;
  begin
    perform public.apply_carrier_upload(a, a, old || jsonb_build_object('source_as_of', today + 1));
  exception when raise_exception then
    rejected := sqlerrm;
  end;
  assert rejected = 'report_date_future', 'future cutoffs must be rejected';

  assert (public.apply_carrier_upload(a, a, fresh - 'source_as_of') ->> 'already_imported')::boolean;

  result := public.apply_carrier_upload(a, a, pg_temp.payload(
    'gnp', 'GNP', 'paid_receipts', 'f',
    jsonb_build_array(rows->0 || jsonb_build_object('paid_on', today - 180, 'carrier_status', 'pagado'))
  ) || jsonb_build_object('source_as_of', today - 179));
  assert not (result ->> 'already_imported')::boolean;
  assert (select paid_on from public.carrier_receipt_observations where upload_id = (result ->> 'upload_id')::uuid) = today - 180;

  raise notice 'PASS report cutoff and historical payments';
end $$;

-- A current export can legitimately contain historical renewal cycles; retain the observation
-- but do not shorten an existing term.
do $$
declare
  a uuid := (select agent from t);
  rows jsonb := jsonb_build_array(jsonb_build_object(
    'policy_number', '900000072', 'client_name', 'VIGENCIA PRUEBA', 'source_row_number', 1,
    'channel', 'unknown', 'renewal_status', 'por_renovar', 'raw_carrier_status', 'POR VENCER',
    'end_on', '2027-01-20'));
  current_payload jsonb := pg_temp.payload('qualitas', 'Quálitas', 'renewals', 'd', rows)
    || jsonb_build_object('source_report', 'qualitas_por_vencer');
  old_payload jsonb := pg_temp.payload('qualitas', 'Quálitas', 'renewals', 'e',
    jsonb_build_array(rows->0 || jsonb_build_object(
      'end_on', '2026-11-30', 'renewal_status', 'cancelada_no_renovable',
      'raw_carrier_status', 'NO RENOVADA')))
    || jsonb_build_object('source_report', 'qualitas_no_renovadas');
  result jsonb;
begin
  perform public.apply_carrier_upload(a, a, current_payload);
  result := public.apply_carrier_upload(a, a, old_payload);
  assert (result -> 'counts' ->> 'observations')::integer = 1;
  assert (result -> 'counts' ->> 'updated_policies')::integer = 0;
  assert (select end_on from public.policies where agent_id = a and policy_number = '900000072') = '2027-01-20';
  raise notice 'PASS previous renewal cycle preserves the current term';
end $$;

rollback;
