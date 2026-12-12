-- Optional connection for Codex Desktop. This migration grants no access until
-- an administrator provisions a token digest for a specific Calistenia account.
begin;

create table if not exists public.c30_codex_access (
  user_id uuid primary key references auth.users(id) on delete cascade,
  token_hash bytea not null unique check (octet_length(token_hash) = 32),
  expires_at timestamptz not null
);
alter table public.c30_codex_access enable row level security;
revoke all on public.c30_codex_access from public, anon, authenticated;

create or replace function public.c30_codex_snapshot(p_token text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp
as $$
declare athlete uuid;
declare target date := (now() at time zone 'Atlantic/Canary')::date + 1;
declare snapshot jsonb;
begin
  if p_token is null or p_token !~ '^[a-f0-9]{64}$' then
    raise exception 'Credencial del agente inválida' using errcode = '42501';
  end if;
  select a.user_id into athlete from public.c30_codex_access a
    where a.token_hash=sha256(convert_to(p_token,'UTF8')) and a.expires_at>now();
  if athlete is null then
    raise exception 'Credencial del agente inválida o vencida' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'revision', s.revision, 'goal', s.goal,
    'config', jsonb_build_object('minutes',c.minutes,'inventory',c.inventory,'blocked_variants',c.blocked_variants),
    'target_date', target,
    'already_planned', exists(select 1 from public.c30_daily_plans p
      where p.user_id=athlete and p.session_date=target and p.goal_revision=s.revision),
    'history', coalesce((select jsonb_agg(q.entry order by q.trained_at desc) from (
      select h.trained_at, jsonb_build_object(
        'date', (extract(epoch from h.trained_at)*1000)::bigint,
        'seconds',h.payload->'seconds','rating',h.payload->'rating',
        'feedback',jsonb_build_object('completion',h.payload#>'{feedback,completion}',
          'notes',left(coalesce(h.payload#>>'{feedback,notes}',''),1000)),
        'records',coalesce((select jsonb_agg(jsonb_build_object(
          'k',r.value->'k','name',r.value->'name','reps',r.value->'reps',
          'kg',r.value->'kg','unit',r.value->'unit')) from (
          select value from jsonb_array_elements(case when jsonb_typeof(h.payload->'records')='array'
            then h.payload->'records' else '[]'::jsonb end) limit 60
        ) r),'[]'::jsonb)
      ) as entry
      from public.c30_sessions h where h.user_id=athlete
      order by h.trained_at desc limit 14
    ) q),'[]'::jsonb)
  ) into snapshot
  from public.c30_coach_settings s join public.c30_training_config c using(user_id)
  where s.user_id=athlete;
  return snapshot;
end;
$$;

create or replace function public.c30_codex_save(p_token text,p_revision uuid,p_date date,p_proposal jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp
as $$
declare athlete uuid;
declare target date := (now() at time zone 'Atlantic/Canary')::date + 1;
declare saved date;
begin
  if p_token is null or p_token !~ '^[a-f0-9]{64}$' then
    raise exception 'Credencial del agente inválida' using errcode = '42501';
  end if;
  select a.user_id into athlete from public.c30_codex_access a
    where a.token_hash=sha256(convert_to(p_token,'UTF8')) and a.expires_at>now();
  if athlete is null then
    raise exception 'Credencial del agente inválida o vencida' using errcode = '42501';
  end if;
  if p_date is distinct from target or p_revision is null then
    raise exception 'La propuesta debe corresponder a mañana y al objetivo vigente';
  end if;
  if p_proposal is null or jsonb_typeof(p_proposal) <> 'object' or octet_length(p_proposal::text)>12000
    or coalesce(p_proposal->>'kind','') not in ('work','rest') or nullif(btrim(p_proposal->>'why'),'') is null then
    raise exception 'Formato de propuesta inválido';
  end if;
  if not exists(select 1 from public.c30_coach_settings s where s.user_id=athlete and s.revision=p_revision) then
    return jsonb_build_object('status','goal_changed','date',target);
  end if;
  insert into public.c30_daily_plans(user_id,session_date,goal_revision,proposal)
    select s.user_id,target,s.revision,p_proposal from public.c30_coach_settings s
    where s.user_id=athlete and s.revision=p_revision
    on conflict (user_id,session_date,goal_revision) do nothing returning session_date into saved;
  return jsonb_build_object('status',case when saved is not null then 'saved'
    when exists(select 1 from public.c30_daily_plans p where p.user_id=athlete and p.session_date=target
      and p.goal_revision=p_revision) then 'already_planned' else 'goal_changed' end,'date',target);
end;
$$;

revoke all on function public.c30_codex_snapshot(text) from public, anon, authenticated;
revoke all on function public.c30_codex_save(text,uuid,date,jsonb) from public, anon, authenticated;
grant execute on function public.c30_codex_snapshot(text) to anon;
grant execute on function public.c30_codex_save(text,uuid,date,jsonb) to anon;
commit;
