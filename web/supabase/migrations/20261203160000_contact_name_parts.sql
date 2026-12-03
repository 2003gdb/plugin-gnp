-- Every person's name the same way (owner, 2026-12-02): nombre(s), apellido paterno, apellido materno,
-- "igual para todas las personas". The full name (contacts.name) is always built from the parts. When only
-- a full name is written (a relative added in one box, a new client, the Excel's first step), it is split:
-- the last two words are the surnames, and César corrects the parts if needed.

create function public.name_parts(p_name text, out first_names text, out last_name_1 text,
  out last_name_2 text)
  language plpgsql immutable set search_path = ''
as $$
declare
  normalized text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  w text[] := string_to_array(normalized, ' ');
  n integer := cardinality(w);
begin
  if normalized = '' then return; end if;
  if n = 1 then first_names := w[1];
  elsif n = 2 then first_names := w[1]; last_name_1 := w[2];
  else first_names := array_to_string(w[1:n - 2], ' '); last_name_1 := w[n - 1]; last_name_2 := w[n];
  end if;
end;
$$;

create function public.contact_full_name() returns trigger
  language plpgsql set search_path = ''
as $$
declare
  v_parts record;
begin
  -- A company keeps its name as written.
  if new.person_type = 'moral' then return new; end if;
  if (tg_op = 'INSERT' and new.first_names is null and new.last_name_1 is null
        and new.last_name_2 is null)
    or (tg_op = 'UPDATE' and new.name is distinct from old.name
        and new.first_names is not distinct from old.first_names
        and new.last_name_1 is not distinct from old.last_name_1
        and new.last_name_2 is not distinct from old.last_name_2) then
    v_parts := public.name_parts(new.name);
    new.first_names := v_parts.first_names;
    new.last_name_1 := v_parts.last_name_1;
    new.last_name_2 := v_parts.last_name_2;
  end if;
  new.name := concat_ws(' ', nullif(btrim(new.first_names), ''), nullif(btrim(new.last_name_1), ''),
    nullif(btrim(new.last_name_2), ''));
  return new;
end;
$$;
create trigger contacts_full_name
  before insert or update of name, first_names, last_name_1, last_name_2, person_type on public.contacts
  for each row execute function public.contact_full_name();

-- The few people with only a full name today get their parts. A cleanup: updated_at stays.
alter table public.contacts disable trigger contacts_touch;
update public.contacts c
  set (first_names, last_name_1, last_name_2) = (select * from public.name_parts(c.name))
  where c.first_names is null and c.last_name_1 is null and c.last_name_2 is null
    and btrim(c.name) <> '' and c.person_type is distinct from 'moral';
alter table public.contacts enable trigger contacts_touch;
