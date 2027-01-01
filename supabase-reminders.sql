-- Apply after supabase-coach.sql in the Calistenia Supabase project.
begin;

create extension if not exists pg_cron;
create extension if not exists pg_net;

create table if not exists public.c30_reminder_devices (
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null check (length(endpoint) between 8 and 2048),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth_secret text not null check (auth_secret ~ '^[A-Za-z0-9_-]{22}$'),
  last_attempt_at timestamptz,
  last_sent_on date,
  primary key (user_id, endpoint)
);

alter table public.c30_reminder_devices enable row level security;
revoke all on public.c30_reminder_devices from public, anon, authenticated;
grant select (user_id, endpoint), insert (user_id, endpoint, p256dh, auth_secret), delete
  on public.c30_reminder_devices to authenticated;
grant select, update, delete on public.c30_reminder_devices to service_role;

drop policy if exists c30_reminder_devices_owner on public.c30_reminder_devices;
create policy c30_reminder_devices_owner on public.c30_reminder_devices to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

select vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text,'-',''), 'c30_reminder_secret')
  where not exists (select 1 from vault.decrypted_secrets where name = 'c30_reminder_secret');

create or replace function public.c30_reminder_vapid(p_keys jsonb default null)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp
as $$
declare keys jsonb;
begin
  if p_keys is not null then perform pg_advisory_xact_lock(630030); end if;
  select decrypted_secret::jsonb into keys from vault.decrypted_secrets where name = 'c30_reminder_vapid';
  if keys is null and p_keys is not null then
    perform vault.create_secret(p_keys::text,'c30_reminder_vapid');
    keys := p_keys;
  end if;
  return keys;
end;
$$;

create or replace function public.c30_claim_training_reminders(p_secret text)
returns table (user_id uuid, endpoint text, p256dh text, auth_secret text, training_day date)
language plpgsql security definer set search_path = pg_catalog, pg_temp
as $$
begin
  if p_secret is null or not exists (
    select 1 from vault.decrypted_secrets v where v.name = 'c30_reminder_secret'
      and sha256(convert_to(v.decrypted_secret,'UTF8')) = sha256(convert_to(p_secret,'UTF8'))
  ) then raise exception 'Solicitud no autorizada' using errcode = '42501'; end if;

  return query
  with local_clock as (
    select now() at time zone 'Atlantic/Canary' as local_now
  ), due as (
    select d.user_id, d.endpoint, local_now::date as training_day
      from public.c30_reminder_devices d
      left join public.c30_coach_settings s on s.user_id = d.user_id
      cross join local_clock
      left join public.c30_daily_plans p on p.user_id = d.user_id
        and p.goal_revision = s.revision and p.session_date = local_now::date
      where local_now::time >= time '06:30' and local_now::time < time '06:35'
        and d.last_sent_on is distinct from local_now::date
        and (d.last_attempt_at is null or d.last_attempt_at < now() - interval '50 seconds')
        and case
          when p.proposal is not null then p.proposal->>'kind' is distinct from 'rest'
          when jsonb_typeof(s.goal->'days') = 'array' then
            exists (select 1 from jsonb_array_elements_text(s.goal->'days') as day(value)
                    where day.value = extract(dow from local_now)::int::text)
          else true
        end
        and not exists (
          select 1 from public.c30_sessions h where h.user_id = d.user_id
            and h.trained_at >= (local_now::date::timestamp at time zone 'Atlantic/Canary')
            and h.payload#>>'{feedback,completion}' = 'complete'
        )
      order by d.last_attempt_at nulls first, d.user_id, d.endpoint
      limit 25 for update of d skip locked
  )
  update public.c30_reminder_devices d set last_attempt_at = now()
    from due where d.user_id = due.user_id and d.endpoint = due.endpoint
    returning d.user_id, d.endpoint, d.p256dh, d.auth_secret, due.training_day;
end;
$$;

revoke all on function public.c30_claim_training_reminders(text), public.c30_reminder_vapid(jsonb)
  from public, anon, authenticated;
grant execute on function public.c30_claim_training_reminders(text), public.c30_reminder_vapid(jsonb) to service_role;

select cron.schedule('c30-training-reminder','30-34 5,6 * * *', $cron$
  select net.http_post(
    url := 'https://lezlezzbsovavuvtnlfp.supabase.co/functions/v1/c30-training-reminder',
    headers := jsonb_build_object('Content-Type','application/json','x-c30-reminder-secret',config.decrypted_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  ) from vault.decrypted_secrets config
  where config.name = 'c30_reminder_secret'
    and (now() at time zone 'Atlantic/Canary')::time >= time '06:30'
    and (now() at time zone 'Atlantic/Canary')::time < time '06:35';
$cron$);

commit;
