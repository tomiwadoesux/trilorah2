-- Sound-check reports from churches that opted in (controller/recipes/report.ts):
-- which taught app, which version, which recipe, which steps resolved and which
-- did not. Nothing identifies the church — no user, no account, no address is
-- stored. The website's /api/recipes/report inserts as the anon role; only the
-- service role (which bypasses RLS) reads, for /recipes/health.

create table if not exists public.recipe_reports (
  id bigint generated always as identity primary key,
  received_at timestamptz not null default now(),
  at timestamptz not null,
  platform text not null check (platform in ('windows', 'macos')),
  trilorah_version text not null,
  app_id text not null,
  app_name text not null,
  app_version text,
  recipe_source text not null check (recipe_source in ('shipped', 'catalog', 'taught')),
  recipe_revision integer,
  recipe_versions text,
  abilities text[] not null,
  ok boolean not null,
  broken jsonb not null default '[]'::jsonb,
  -- Steps that resolved only without one stale cue: the warning before the break.
  healed jsonb not null default '[]'::jsonb
);

create index if not exists recipe_reports_app_idx on public.recipe_reports (app_id, app_version, received_at desc);

alter table public.recipe_reports enable row level security;

-- Anyone may file a report; nobody but the service role may read one.
drop policy if exists "a church may file a sound-check report" on public.recipe_reports;
create policy "a church may file a sound-check report"
  on public.recipe_reports for insert to anon, authenticated with check (true);

grant insert on public.recipe_reports to anon, authenticated;
revoke select, update, delete on public.recipe_reports from anon, authenticated;
