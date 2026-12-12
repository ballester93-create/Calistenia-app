-- Run once in Supabase SQL Editor as the project owner. Safe to reapply.
begin;

create table if not exists public.c30_coach_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision uuid not null,
  goal jsonb not null check (jsonb_typeof(goal) = 'object'),
  tests jsonb not null default '[]'::jsonb check (jsonb_typeof(tests) = 'array')
);

create table if not exists public.c30_daily_plans (
  user_id uuid not null references auth.users(id) on delete cascade,
  session_date date not null,
  goal_revision uuid not null,
  created_at timestamptz not null default now(),
  proposal jsonb not null check (jsonb_typeof(proposal) = 'object'),
  primary key (user_id, session_date, goal_revision)
);

alter table public.c30_coach_settings enable row level security;
alter table public.c30_daily_plans enable row level security;
revoke all on public.c30_coach_settings, public.c30_daily_plans from public, anon, authenticated;
grant select, insert, update on public.c30_coach_settings to authenticated;
grant select on public.c30_daily_plans to authenticated;
grant select on public.c30_coach_settings to service_role;
grant select, insert on public.c30_daily_plans to service_role;
grant select on public.c30_sessions to service_role;

drop policy if exists c30_coach_settings_owner on public.c30_coach_settings;
create policy c30_coach_settings_owner on public.c30_coach_settings for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists c30_daily_plans_owner on public.c30_daily_plans;
create policy c30_daily_plans_owner on public.c30_daily_plans for select to authenticated
  using ((select auth.uid()) = user_id);

commit;
