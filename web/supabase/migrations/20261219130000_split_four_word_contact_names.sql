-- Owner (2026-12-19): name parts that can be assumed are split without asking.
-- Besides three plain words, also split:
--   four plain words              "Miguel Angel Bautista Diaz"     → Miguel Angel / Bautista / Diaz
--   de/del/la/las/los in the name "María de Lourdes Pérez Zuniga"  → María de Lourdes / Pérez / Zuniga
-- Still asked: two words, five or more plain words, "y", initials, and particles near the surnames
-- ("María de la Luz Hernández", "Gomez Del Villar"), where the split is a guess.
create function public.split_contact_name(full_name text) returns text[]
language plpgsql immutable strict set search_path = '' as $$
declare
  words constant text[] := regexp_split_to_array(btrim(full_name), '[[:space:]]+');
  n constant int := cardinality(words);
  particles constant text[] := array['de', 'del', 'la', 'las', 'los', 'y'];
  plain int := 0;
begin
  if n < 3 then return null; end if;
  for i in 1..n loop
    if words[i] !~ '^[[:alpha:]]{2,}$' then return null; end if;
    if lower(words[i]) <> all(particles) then plain := plain + 1; end if;
  end loop;
  if not (
    (plain = n and n <= 4)
    or (plain = 4 and lower(words[2]) = any(particles) and lower(words[n - 2]) <> all(particles)
        and 'y' <> all(array(select lower(w) from unnest(words) w)))
  ) then
    return null;
  end if;
  return array[array_to_string(words[1:n - 2], ' '), words[n - 1], words[n]];
end $$;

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
      inferred := public.split_contact_name(new.name);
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

drop function public.split_three_word_name(text);

with inferred as (
  select id, public.split_contact_name(name) as parts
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
