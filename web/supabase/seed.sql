-- LOCAL ONLY. `supabase db reset` / first `supabase start` run this after the migrations.
-- `supabase db push` never runs it, so production is not affected.
--
-- config.toml exposes the schema `portal_api` to PostgREST. In production it is created by the
-- backend repo (insurance-agent-platform/apps/server). Locally there is no backend, so we create
-- an empty schema with the standard Supabase grants. Without it PostgREST fails to start.
-- Portal case-file views (WhatsApp/engine) will answer "not found" locally; the CRM does not need them.
create schema if not exists portal_api;
grant usage on schema portal_api to anon, authenticated, service_role;
