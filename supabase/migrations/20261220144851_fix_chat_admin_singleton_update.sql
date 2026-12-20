-- PostgREST rejects UPDATE without an explicit row filter (safeupdate).
-- Only the singleton configuration row may be changed by an administrator.
create or replace function public.chat_admin(p_limit integer default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if public.is_admin() is distinct from true then raise insufficient_privilege; end if;
  if p_limit is not null then
    update public.chat_limits set daily_limit = p_limit where singleton is true;
    if not found then raise exception 'Configurazione quote chat assente'; end if;
  end if;
  return jsonb_build_object('limit',(select daily_limit from public.chat_limits),
    'usage',coalesce((select jsonb_object_agg(account_id,jsonb_build_object('today',daily,'month',monthly))
      from (select account_id,count(*) filter(where started_at>=date_trunc('day',now(),'Europe/Rome')) daily,
        count(*) monthly from public.chat_attempts
        where state='completed' and started_at>=date_trunc('month',now(),'Europe/Rome')
        group by account_id) totals),'{}'::jsonb));
end $$;
revoke all on function public.chat_admin(integer) from public, anon;
grant execute on function public.chat_admin(integer) to authenticated;
