-- Private, per-account equipment and session duration. Set the inventory in Supabase.
begin;
create table if not exists public.c30_training_config (
  user_id uuid primary key references auth.users(id) on delete cascade,
  minutes integer not null check (minutes between 5 and 60),
  inventory jsonb not null check (jsonb_typeof(inventory) = 'array'),
  blocked_variants text[] not null default '{}'
);
alter table public.c30_training_config enable row level security;
revoke all on public.c30_training_config from public, anon, authenticated;
grant select on public.c30_training_config to authenticated, service_role;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public'
    and tablename = 'c30_training_config' and policyname = 'c30_training_config_owner') then
    create policy c30_training_config_owner on public.c30_training_config for select to authenticated
      using ((select auth.uid()) = user_id);
  end if;
end; $$;
commit;
