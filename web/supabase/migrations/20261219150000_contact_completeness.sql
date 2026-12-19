-- Owner (2026-12-19): without a filter, the clients with the most complete data come first, and the
-- fields that are usually filled weigh more ("por prioridad, los campos que normalmente se llenan").
-- Weights follow how often each field was filled on 2026-12-19:
--   4  name (or business name), gender, address, birth date, person type, RFC   (84-99%)
--   3  phone, email                                                             (~77%)
--   2  fiscal name                                                              (68%)
--   1  everything else in the client card                                       (0-14%)
-- The address counts once, whichever of street, postal code or colony is there.
alter table public.contacts add column completeness smallint not null generated always as ((
  4 * (
      (coalesce(btrim(first_names), '') <> '' or coalesce(btrim(business_name), '') <> '')::int
    + (coalesce(btrim(gender), '') <> '')::int
    + (coalesce(btrim(street), '') <> '' or coalesce(btrim(postal_code), '') <> ''
       or coalesce(btrim(colony), '') <> '')::int
    + (birth_date is not null)::int
    + (coalesce(btrim(person_type), '') <> '')::int
    + (coalesce(btrim(rfc), '') <> '')::int)
  + 3 * (
      (coalesce(btrim(phone), '') <> '')::int
    + (coalesce(btrim(email), '') <> '')::int)
  + 2 * (coalesce(btrim(fiscal_name), '') <> '')::int
  + (coalesce(btrim(municipality), '') <> '')::int
  + (coalesce(btrim(state), '') <> '')::int
  + (coalesce(btrim(curp), '') <> '')::int
  + (coalesce(btrim(nationality), '') <> '')::int
  + (coalesce(btrim(birth_country), '') <> '')::int
  + (coalesce(btrim(phone_type), '') <> '')::int
  + (coalesce(btrim(business), '') <> '')::int
  + (coalesce(btrim(occupation), '') <> '')::int
  + (coalesce(btrim(marital_status), '') <> '')::int
  + (coalesce(btrim(income_range), '') <> '')::int
  + (coalesce(btrim(medical_service), '') <> '')::int
  + (coalesce(btrim(retirement), '') <> '')::int
  + (coalesce(btrim(fiscal_regime), '') <> '')::int
  + (coalesce(btrim(notes), '') <> '')::int
  + (age is not null)::int
  + (conditions is not null)::int
  + (pep is not null)::int
)::smallint) stored;

-- The clients list order: most complete first, then newest.
create index contacts_list_completeness_idx
  on public.contacts (agent_id, completeness desc, created_at desc, id desc)
  where direct_contact;
