-- One policy per (agent, insurer, policy number). Needs 20261213120000_multi_carrier_import (the keys).
-- 1. Joins existing duplicates: the oldest policy stays; it takes the empty fields, the cancellation,
--    review notes, follow-ups, documents and any role it lacks from the others, which are deleted.
--    Contacts are never deleted: a contact left without policies is joined later with "Unir en uno".
-- 2. Replaces the plain lookup index with a unique one.

do $$
declare
  v_keep record;
  v_dup record;
begin
  for v_keep in
    select distinct on (p.agent_id, public.insurer_key(p.insurer), public.policy_number_key(p.policy_number))
      p.id, p.agent_id, public.insurer_key(p.insurer) as ik, public.policy_number_key(p.policy_number) as pk
    from public.policies p
    where p.policy_number is not null
      and exists (
        select 1 from public.policies o
        where o.agent_id = p.agent_id and o.id <> p.id and o.policy_number is not null
          and public.insurer_key(o.insurer) = public.insurer_key(p.insurer)
          and public.policy_number_key(o.policy_number) = public.policy_number_key(p.policy_number))
    order by p.agent_id, public.insurer_key(p.insurer), public.policy_number_key(p.policy_number),
      p.created_at asc, p.id asc
  loop
    for v_dup in
      select o.* from public.policies o
      where o.agent_id = v_keep.agent_id and o.id <> v_keep.id and o.policy_number is not null
        and public.insurer_key(o.insurer) = v_keep.ik
        and public.policy_number_key(o.policy_number) = v_keep.pk
      order by o.created_at asc, o.id asc
    loop
      perform set_config('app.actor', v_keep.agent_id::text, true);
      update public.policies k set
        vehicle_id = coalesce(k.vehicle_id, v_dup.vehicle_id),
        previous_policy_number = coalesce(k.previous_policy_number, v_dup.previous_policy_number),
        renewal_policy_number = coalesce(k.renewal_policy_number, v_dup.renewal_policy_number),
        issued_on = coalesce(k.issued_on, v_dup.issued_on),
        start_on = coalesce(k.start_on, v_dup.start_on),
        end_on = coalesce(k.end_on, v_dup.end_on),
        new_or_renewal = coalesce(k.new_or_renewal, v_dup.new_or_renewal),
        business_name = coalesce(k.business_name, v_dup.business_name),
        product = coalesce(k.product, v_dup.product),
        package = coalesce(k.package, v_dup.package),
        indemnity_type = coalesce(k.indemnity_type, v_dup.indemnity_type),
        payment_channel = coalesce(k.payment_channel, v_dup.payment_channel),
        payment_frequency = coalesce(k.payment_frequency, v_dup.payment_frequency),
        payments_count = coalesce(k.payments_count, v_dup.payments_count),
        net_premium = coalesce(k.net_premium, v_dup.net_premium),
        policy_fee = coalesce(k.policy_fee, v_dup.policy_fee),
        installment_surcharge = coalesce(k.installment_surcharge, v_dup.installment_surcharge),
        tax = coalesce(k.tax, v_dup.tax),
        total_premium = coalesce(k.total_premium, v_dup.total_premium),
        commission = coalesce(k.commission, v_dup.commission),
        commission_paid = coalesce(k.commission_paid, v_dup.commission_paid),
        payment_status = coalesce(k.payment_status, v_dup.payment_status),
        payment_date = coalesce(k.payment_date, v_dup.payment_date),
        receipts = case when k.receipts = '[]'::jsonb then v_dup.receipts else k.receipts end,
        coverages = case when k.coverages = '[]'::jsonb then v_dup.coverages else k.coverages end,
        discounts = case when k.discounts = '{}'::text[] then v_dup.discounts else k.discounts end,
        special_authorization = coalesce(k.special_authorization, v_dup.special_authorization),
        agent_info = v_dup.agent_info || k.agent_info,
        beneficiary_clause = coalesce(k.beneficiary_clause, v_dup.beneficiary_clause),
        cancel_ot = coalesce(k.cancel_ot, v_dup.cancel_ot),
        cancel_date = coalesce(k.cancel_date, v_dup.cancel_date),
        cancelled = k.cancelled or v_dup.cancelled,
        observations = coalesce(k.observations, v_dup.observations),
        review_notes = array(select distinct n from unnest(k.review_notes || v_dup.review_notes) n),
        extra = v_dup.extra || k.extra,
        line = coalesce(k.line, v_dup.line),
        source = coalesce(k.source, v_dup.source)
      where k.id = v_keep.id;

      update public.client_followups set policy_id = v_keep.id
      where agent_id = v_keep.agent_id and policy_id = v_dup.id;
      update public.client_documents set policy_id = v_keep.id
      where agent_id = v_keep.agent_id and policy_id = v_dup.id;

      -- A role the kept policy lacks moves over; the kept contratante is never replaced.
      insert into public.policy_people (agent_id, policy_id, contact_id, role)
      select pp.agent_id, v_keep.id, pp.contact_id, pp.role
      from public.policy_people pp
      where pp.policy_id = v_dup.id
        and not exists (
          select 1 from public.policy_people k where k.policy_id = v_keep.id and k.role = pp.role);

      delete from public.policies where id = v_dup.id;
    end loop;
  end loop;
end $$;

drop index public.policies_insurer_policy_key_idx;
create unique index policies_insurer_policy_key_uidx
  on public.policies (agent_id, public.insurer_key(insurer), public.policy_number_key(policy_number))
  where policy_number is not null;
