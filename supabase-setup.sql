-- CALISTHENICS 30: run in Supabase SQL Editor as project owner.
begin;
create table if not exists public.c30_sessions (
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id text not null,
  trained_at timestamptz not null,
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  primary key (user_id, session_id)
);
create index if not exists c30_sessions_user_date on public.c30_sessions(user_id, trained_at);
create table if not exists public.c30_profile (
  user_id uuid not null references auth.users(id) on delete cascade,
  exercise text not null,
  reps integer not null check (reps between 1 and 100),
  primary key (user_id, exercise)
);
alter table public.c30_sessions enable row level security;
alter table public.c30_profile enable row level security;
revoke all on public.c30_sessions, public.c30_profile from anon, public;
grant select, insert on public.c30_sessions to authenticated;
grant select, insert, update on public.c30_profile to authenticated;
drop policy if exists c30_sessions_read on public.c30_sessions;
create policy c30_sessions_read on public.c30_sessions for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists c30_sessions_insert on public.c30_sessions;
create policy c30_sessions_insert on public.c30_sessions for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists c30_profile_read on public.c30_profile;
create policy c30_profile_read on public.c30_profile for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists c30_profile_insert on public.c30_profile;
create policy c30_profile_insert on public.c30_profile for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists c30_profile_update on public.c30_profile;
create policy c30_profile_update on public.c30_profile for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
commit;
