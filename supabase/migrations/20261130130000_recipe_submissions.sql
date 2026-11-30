-- Recipes churches offer for the catalogue ("send this to Trilorah" in the
-- Console; controller/recipes/submit.ts): the recipe itself, the app's name
-- and version, Trilorah's version and platform. Nothing identifies the church.
-- The website's /api/recipes/submit inserts as the anon role; the owner reads
-- and takes one into controller/recipes/shipped with
-- scripts/review-recipe-submissions.mjs (service role), which also marks it.

create table if not exists public.recipe_submissions (
  id bigint generated always as identity primary key,
  received_at timestamptz not null default now(),
  at timestamptz not null,
  platform text not null check (platform in ('windows', 'macos')),
  trilorah_version text not null,
  app_id text not null,
  app_name text not null,
  app_version text,
  rehearsed boolean,
  recipe jsonb not null,
  -- new → taken (copied into shipped) | declined, set by the review script.
  status text not null default 'new' check (status in ('new', 'taken', 'declined')),
  reviewed_at timestamptz,
  review_note text
);

create index if not exists recipe_submissions_status_idx on public.recipe_submissions (status, received_at desc);

alter table public.recipe_submissions enable row level security;

drop policy if exists "a church may offer a recipe" on public.recipe_submissions;
create policy "a church may offer a recipe"
  on public.recipe_submissions for insert to anon, authenticated with check (true);

grant insert on public.recipe_submissions to anon, authenticated;
revoke select, update, delete on public.recipe_submissions from anon, authenticated;
