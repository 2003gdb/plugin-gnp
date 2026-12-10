-- Infer name components only for three unambiguous words.
create function public.split_three_word_name(full_name text) returns text[]
language sql immutable strict set search_path = '' as $$
  select case
    when array[lower(parts[1]), lower(parts[2]), lower(parts[3])] && array['de', 'del', 'la', 'las', 'los', 'y'] then null
    else parts
  end
  from (
    select regexp_match(full_name, '^[[:space:]]*([[:alpha:]]{2,})[[:space:]]+([[:alpha:]]{2,})[[:space:]]+([[:alpha:]]{2,})[[:space:]]*$') as parts
  ) parsed;
$$;

create or replace function public.contact_full_name() returns trigger
language plpgsql set search_path = '' as $$
declare
  combined text := concat_ws(' ', nullif(btrim(new.first_names), ''),
    nullif(btrim(new.last_name_1), ''), nullif(btrim(new.last_name_2), ''));
  previous text;
  parts_changed boolean;
  inferred text[];
begin
  if new.person_type = 'moral' then return new; end if;
  if tg_op = 'INSERT' then
    if combined = '' then
      inferred := public.split_three_word_name(new.name);
      if inferred is not null then
        new.first_names := inferred[1];
        new.last_name_1 := inferred[2];
        new.last_name_2 := inferred[3];
        new.name := array_to_string(inferred, ' ');
      end if;
      return new;
    end if;
    if btrim(new.name) <> '' and new.name is distinct from combined then
      raise exception 'name parts require a complete explicit name' using errcode = '22023';
    end if;
    new.name := combined;
    return new;
  end if;
  previous := concat_ws(' ', nullif(btrim(old.first_names), ''),
    nullif(btrim(old.last_name_1), ''), nullif(btrim(old.last_name_2), ''));
  parts_changed := new.first_names is distinct from old.first_names
    or new.last_name_1 is distinct from old.last_name_1 or new.last_name_2 is distinct from old.last_name_2;
  if parts_changed then
    -- Explicit removal of supplemental parts (including a guarded import rollback) retains the literal name.
    if combined = '' and new.name is not distinct from old.name then return new; end if;
    if old.name is distinct from previous and new.name is not distinct from old.name
      and new.name is distinct from combined then
      raise exception 'legacy name requires complete explicit parts' using errcode = '22023';
    end if;
    if new.name is distinct from old.name and new.name is distinct from combined then
      raise exception 'name parts require a complete explicit name' using errcode = '22023';
    end if;
    if combined = '' then raise exception 'name cannot be empty' using errcode = '22023'; end if;
    new.name := combined;
  elsif new.name is distinct from old.name and previous <> '' and new.name is distinct from combined then
    raise exception 'structured name requires explicit parts' using errcode = '22023';
  end if;
  -- In particular, person_type-only changes retain an unknown legacy name byte for byte.
  return new;
end $$;

with inferred as (
  select id, public.split_three_word_name(name) as parts
  from public.contacts
  where person_type is distinct from 'moral'
    and first_names is null and last_name_1 is null and last_name_2 is null
)
update public.contacts as contact
set first_names = inferred.parts[1],
    last_name_1 = inferred.parts[2],
    last_name_2 = inferred.parts[3],
    name = array_to_string(inferred.parts, ' ')
from inferred
where contact.id = inferred.id and inferred.parts is not null;
