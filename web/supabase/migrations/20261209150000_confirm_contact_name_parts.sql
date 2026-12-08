-- Preserve literal imported names until the agent confirms their components.
create or replace function public.contact_full_name() returns trigger
language plpgsql set search_path = '' as $$
declare
  combined text := concat_ws(' ', nullif(btrim(new.first_names), ''),
    nullif(btrim(new.last_name_1), ''), nullif(btrim(new.last_name_2), ''));
  previous text;
  parts_changed boolean;
begin
  if new.person_type = 'moral' then return new; end if;
  if tg_op = 'INSERT' then
    if combined = '' then return new; end if;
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
