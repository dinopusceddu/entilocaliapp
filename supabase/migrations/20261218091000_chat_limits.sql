-- Store counters only. No prompts, answers or provider credentials.
create table public.chat_limits (
  singleton boolean primary key default true check(singleton),
  daily_limit integer not null check (daily_limit between 1 and 10000)
);
insert into public.chat_limits(daily_limit) values(20);
create table public.chat_attempts (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users(id) on delete cascade,
  started_at timestamptz not null default now(),
  state text not null default 'pending' check(state in ('pending','completed','failed'))
);
create index chat_attempts_user_time on public.chat_attempts(account_id, started_at);
alter table public.chat_limits enable row level security;
alter table public.chat_attempts enable row level security;
revoke all on table public.chat_limits, public.chat_attempts from public, anon, authenticated;

-- Called exclusively from the authenticated Edge Function, using its service role.
create function public.chat_reserve(p_user uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  day_start timestamptz;
  cap integer;
  ticket uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 2048));
  day_start := date_trunc('day',now(),'Europe/Rome');
  select daily_limit into strict cap from public.chat_limits;
  if (select count(*) from public.chat_attempts where account_id=p_user
      and started_at > now()-interval '1 minute') >= 12 then return 'rate'; end if;
  if (select count(*) from public.chat_attempts where account_id=p_user and started_at >= day_start
      and (state='completed' or (state='pending' and started_at > now()-interval '3 minutes'))) >= cap
    then return 'daily'; end if;
  insert into public.chat_attempts(account_id) values(p_user) returning id into ticket;
  return ticket::text;
end $$;

create function public.chat_finish(p_id uuid, p_success boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.chat_attempts set state=case when p_success then 'completed' else 'failed' end
    where id=p_id and state='pending' and started_at > now()-interval '3 minutes';
  return found;
end $$;
revoke all on function public.chat_reserve(uuid), public.chat_finish(uuid,boolean) from public, anon, authenticated;
grant execute on function public.chat_reserve(uuid), public.chat_finish(uuid,boolean) to service_role;

create function public.chat_admin(p_limit integer default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if public.is_admin() is distinct from true then raise insufficient_privilege; end if;
  if p_limit is not null then update public.chat_limits set daily_limit=p_limit; end if;
  return jsonb_build_object('limit',(select daily_limit from public.chat_limits),
    'usage',coalesce((select jsonb_object_agg(account_id,jsonb_build_object('today',daily,'month',monthly))
      from (select account_id,count(*) filter(where started_at>=date_trunc('day',now(),'Europe/Rome')) daily,
        count(*) monthly from public.chat_attempts
        where state='completed' and started_at>=date_trunc('month',now(),'Europe/Rome')
        group by account_id) totals),'{}'::jsonb));
end $$;
revoke all on function public.chat_admin(integer) from public, anon;
grant execute on function public.chat_admin(integer) to authenticated;
