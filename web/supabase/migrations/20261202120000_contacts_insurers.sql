-- The insurers each client has policies with (GNP, Quálitas or any other), for the list filter. A plain
-- column with a GIN index keeps the list a single fast query. Imported clients get it from the sheet of
-- each Excel row; when policies get their own table, that table fills this column.
alter table public.contacts add column insurers text[] not null default '{}';
create index contacts_insurers_gin on public.contacts using gin (insurers);

-- Backfill imported clients, with the same rule as the importer (src/lib/excel-import/build.ts): one
-- sheet per insurer, QUALITAS shown as Quálitas, sorted by code point. The touch trigger is off for this
-- update only: nobody edited these rows, and the importer's rollback reads updated_at = created_at as
-- "untouched".
alter table public.contacts disable trigger contacts_touch;
update public.contacts c
set insurers = s.insurers
from (
  select id, array_agg(distinct insurer order by insurer) as insurers
  from (
    select c2.id,
      (case split_part(cell, '!', 1) when 'QUALITAS' then 'Quálitas' else split_part(cell, '!', 1) end)
        collate "C" as insurer
    from public.contacts c2
    cross join lateral jsonb_array_elements_text(c2.data -> '_import' -> 'cells') as cell
  ) rows
  group by id
) s
where s.id = c.id;
alter table public.contacts enable trigger contacts_touch;

-- Insurers among the signed-in agent's clients, for the filter menu. Runs as the caller, so RLS keeps it
-- to the agent's own rows.
create function public.agent_insurers() returns setof text
  language sql stable security invoker set search_path = ''
as $$
  select distinct i from public.contacts c cross join lateral unnest(c.insurers) as i order by 1
$$;
revoke execute on function public.agent_insurers() from public, anon;
grant execute on function public.agent_insurers() to authenticated;
