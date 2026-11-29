-- The service gate's bookkeeping: how many times each device (anonymous
-- Supabase user) used each keyed service today. Written only by the
-- service-gate edge function through gate_bump(); RLS is on with no
-- policies, so the anon and authenticated roles can neither read nor
-- write it — only the service role (which bypasses RLS) can.

create table if not exists public.gate_usage (
  user_id uuid not null,
  day date not null default current_date,
  kind text not null,
  count integer not null default 0,
  primary key (user_id, day, kind)
);

alter table public.gate_usage enable row level security;

-- One atomic bump-and-check. Returns true while the caller is within
-- p_limit for today, false once over it. Atomic so two requests arriving
-- together cannot both slip past the last slot.
create or replace function public.gate_bump(p_user uuid, p_kind text, p_limit integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  new_count integer;
begin
  insert into public.gate_usage as g (user_id, day, kind, count)
  values (p_user, current_date, p_kind, 1)
  on conflict (user_id, day, kind)
  do update set count = g.count + 1
  returning g.count into new_count;
  return new_count <= p_limit;
end;
$$;

-- Only the service role may call it; the gate is the sole caller.
revoke all on function public.gate_bump(uuid, text, integer) from public;
revoke all on function public.gate_bump(uuid, text, integer) from anon;
revoke all on function public.gate_bump(uuid, text, integer) from authenticated;
