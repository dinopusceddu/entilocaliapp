-- Staging only. Requires an existing administrator profile and a privileged SQL session.
-- All writes are rolled back. No account identifiers or usage data are returned.
begin;
select set_config('request.jwt.claim.sub',(select id::text from public.profiles where upper(role)='ADMIN' limit 1),true) is not null as fixture;
set local role authenticated;
do $test$
begin
 if public.chat_admin(5)->>'limit' is distinct from '5' or public.chat_admin(null)->>'limit' is distinct from '5' then raise exception 'save/read failed'; end if;
 begin
  perform public.chat_admin(0);
  raise exception 'zero accepted';
 exception when check_violation then null; end;
 perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
 begin
  perform public.chat_admin(25);
  raise exception 'role check failed';
 exception when insufficient_privilege then null; end;
end $test$;
reset role;
select daily_limit as temporary_limit,has_function_privilege('anon','public.chat_admin(integer)','EXECUTE') as anon_allowed from public.chat_limits;
rollback;
