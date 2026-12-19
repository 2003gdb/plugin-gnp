-- Run after 20261219190000_rfc_matches_name_particles. Same cases as web/src/lib/crm/name-split-cases.json and rfc-match-cases.json.
begin;
do $$
declare
  bad text;
  a uuid := (select id from public.agents order by created_at limit 1);
  c public.contacts;
begin
  select string_agg(name || ' → ' || coalesce(array_to_string(public.split_contact_name(name), ' / '), 'null'), '; ')
  into bad
  from (values
    ('Miguel Angel Bautista Diaz', array['Miguel Angel', 'Bautista', 'Diaz']::text[]),
    ('María de Lourdes Pérez Zuniga', array['María de Lourdes', 'Pérez', 'Zuniga']::text[]),
    ('María de la Luz Hernández', null::text[]),
    ('Ramón de la Rosa Gonzalez', array['Ramón', 'de la Rosa', 'Gonzalez']::text[]),
    ('Juan Carlos Pérez', null::text[]),
    ('Ana Solís', array['Ana', 'Solís', '']::text[]),
    ('Luis Manuel', null::text[]),
    ('J Jesus Aguilar Casillas', null::text[]),
    ('Monserrat Audrey Gomez Del Villar Rodriguez', array['Monserrat Audrey', 'Gomez Del Villar', 'Rodriguez']::text[]),
    ('Candido Chavez Montes de Oca', null::text[]),
    ('Javier Callejas San Pedro', array['Javier', 'Callejas', 'San Pedro']::text[]),
    ('Maria Teresa Gutierrez de Hoyos', array['Maria Teresa', 'Gutierrez', 'de Hoyos']::text[]),
    ('Olga Nayeli Javier Lopez', array['Olga Nayeli', 'Javier', 'Lopez']::text[]),
    ('Ana Pérez López', array['Ana', 'Pérez', 'López']::text[]),
    ('Ana y Pérez Ruiz', null::text[]),
    ('WhatsApp Business', null::text[]),
    ('Hola', null::text[])
  ) t(name, expected)
  where public.split_contact_name(name) is distinct from expected;
  if bad is not null then raise exception 'split_contact_name: %', bad; end if;

  -- A new person: name split, gender from the name, fiscal name and birth date from a trusted RFC.
  insert into public.contacts (agent_id, name, rfc)
  values (a, 'Miguel Angel Bautista Diaz', 'BADM800101ABA') returning * into c;
  if c.first_names is distinct from 'Miguel Angel' or c.gender is distinct from 'masculino'
    or c.fiscal_name is distinct from 'Miguel Angel Bautista Diaz'
    or c.birth_date is distinct from date '1980-01-01' then
    raise exception 'trusted RFC did not fill identity: %', row_to_json(c);
  end if;

  update public.contacts set fiscal_name = 'Nombre fiscal verificado', rfc = rfc
  where id = c.id returning * into c;
  if c.fiscal_name is distinct from 'Nombre fiscal verificado' then
    raise exception 'saved fiscal name overwritten';
  end if;

  -- An RFC whose letters do not belong to the name fills nothing.
  insert into public.contacts (agent_id, name, rfc) values (a, 'Ana Pérez López', 'GODE561231GR8') returning * into c;
  if c.fiscal_name is not null then raise exception 'untrusted rfc filled: %', row_to_json(c); end if;

  -- Saved values are never replaced.
  insert into public.contacts (agent_id, name, gender) values (a, 'Ana Pérez López', 'masculino') returning * into c;
  if c.gender <> 'masculino' then raise exception 'gender overwritten'; end if;

  -- Same cases as web/src/lib/crm/rfc-match-cases.json.
  select string_agg(rfc || ' / ' || coalesce(first_names, '') || ' → ' || public.rfc_matches_name(rfc, first_names, last_name_1, last_name_2)::text, '; ')
  into bad
  from (values
    ('GODE561231GR8', 'Emma', 'Gómez', 'Díaz', true),
    ('GODE561231GR8', 'María Emma', 'Gómez', 'Díaz', true),
    ('GODE561231GR8', 'Emma', 'de la Gómez', 'Díaz', true),
    ('GOXE561231GR8', 'Emma', 'Gómez', null, true),
    ('GODE561231GR8', 'Juan', 'Gómez', 'Díaz', false),
    ('GODE561231GR8', 'Emma', null, null, false),
    ('RAGJ6306156W5', 'JOSE DE JESUS', 'RAMIREZ', 'GARCIA', true),
    ('MACJ830521I10', 'JOSE DE JESUS', 'MARTINEZ', 'CHAVEZ', true),
    ('VASC610721CL6', 'MA DEL CARMEN PILAR', 'VAZQUEZ', 'SANCHEZ', true),
    ('QUHR7406265B5', 'MARIA DEL ROCIO', 'QUIROZ', 'HURTADO', true),
    ('JIMR6708018H5', 'MARIA DEL ROSARIO', 'JIMENEZ', 'MOLES', true),
    ('MUVA850311PS1', 'MARIA DE LOS ANGELES', 'MUÑOZ', 'VALENCIA', true),
    ('RAGJ6306156W5', 'JOSE', 'RAMIREZ', 'GARCIA', true),
    ('RAGJ6306156W5', 'DE LA', 'RAMIREZ', 'GARCIA', false)
  ) t(rfc, first_names, last_name_1, last_name_2, expected)
  where public.rfc_matches_name(rfc, first_names, last_name_1, last_name_2) is distinct from expected;
  if bad is not null then raise exception 'rfc_matches_name: %', bad; end if;

  -- Compound given names with particles after José / María trigger contacts_identity end-to-end.
  insert into public.contacts (agent_id, name, first_names, last_name_1, last_name_2, rfc)
  values (a, 'JOSE DE JESUS RAMIREZ GARCIA', 'JOSE DE JESUS', 'RAMIREZ', 'GARCIA', 'RAGJ6306156W5') returning * into c;
  if c.fiscal_name is distinct from 'JOSE DE JESUS RAMIREZ GARCIA'
    or c.birth_date is distinct from date '1963-06-15'
    or c.person_type is distinct from 'fisica' then
    raise exception 'compound given name RFC did not fill identity: %', row_to_json(c);
  end if;

  if not public.rfc_check_digit_ok('GODE561231GR8') or public.rfc_check_digit_ok('GODE561231GR9') then
    raise exception 'rfc check digit';
  end if;
  raise notice 'PASS contact identity inference';
end $$;
rollback;
