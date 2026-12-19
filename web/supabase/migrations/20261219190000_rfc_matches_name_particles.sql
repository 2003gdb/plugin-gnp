-- Skip SAT particles ("de", "del", "de la", "de los", "y", etc.) inside compound given names too,
-- so names like "José de Jesús", "Ma. del Carmen" and "María de los Ángeles" match the RFC's 4th
-- letter (the first non-particle name after José / María) instead of taking "DE" / "DEL".
-- Mirrors rfcMatchesName in web/src/lib/crm/identity-hints.ts.

create or replace function public.rfc_matches_name(
  rfc text,
  first_names text,
  last_name_1 text,
  last_name_2 text
) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  particles constant text[] := string_to_array('DA DAS DE DEL DER DI DIE EL LA LAS LE LES LOS MAC MC VAN VON Y', ' ');
  given text[];
  first text;
  expected text[];
  surname text;
begin
  if rfc is null or rfc !~ '^[A-ZÑ&]{4}[0-9]{6}[A-Z0-9]{3}$' then return false; end if;
  expected := '{}';
  foreach surname in array array[coalesce(last_name_1, ''), coalesce(last_name_2, '')] loop
    expected := expected || coalesce((
      select left(word, 1)
      from unnest(regexp_split_to_array(btrim(regexp_replace(upper(regexp_replace(normalize(surname, NFD),
        E'[\u0300-\u036f]', '', 'g')), '[^A-Z ]', ' ', 'g')), ' +')) with ordinality as t(word, at)
      where word <> '' and not (word = any(particles))
      order by at limit 1), '');
  end loop;
  select coalesce(array_agg(word order by at), '{}')
  into given
  from unnest(regexp_split_to_array(btrim(regexp_replace(upper(regexp_replace(
    normalize(coalesce(first_names, ''), NFD), E'[\u0300-\u036f]', '', 'g')), '[^A-Z ]', ' ', 'g')), ' +'))
    with ordinality as t(word, at)
  where word <> '' and not (word = any(particles));
  first := case when cardinality(given) > 1 and given[1] in ('JOSE', 'J', 'MARIA', 'MA', 'M')
    then given[2] else given[1] end;
  if expected[1] = '' or coalesce(first, '') = '' then return false; end if;
  return (substr(rfc, 1, 1) in ('X', expected[1]))
    and (substr(rfc, 3, 1) in ('X', expected[2]))
    and (substr(rfc, 4, 1) in ('X', left(first, 1)));
end $$;

-- Re-run contacts_identity for existing contacts whose valid RFC now matches their compound given name.
update public.contacts
set rfc = rfc
where person_type is distinct from 'moral'
  and length(btrim(coalesce(rfc, ''))) = 13
  and public.rfc_check_digit_ok(upper(btrim(rfc)))
  and public.rfc_matches_name(upper(btrim(rfc)), first_names, last_name_1, last_name_2)
  and (
    (coalesce(btrim(fiscal_name), '') = '' and btrim(name) <> '')
    or birth_date is null
    or person_type is null
  );
