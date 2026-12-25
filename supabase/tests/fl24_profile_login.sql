-- Staging only. Exercise the Auth trigger chain without persisting any login.
begin;
do $$
declare
  a uuid := (select uid from fl24.regional_admin_assignments limit 1);
  g uuid := (select id from public.profiles where role='GUEST' limit 1);
  u uuid := gen_random_uuid();
begin
  if a is null or g is null then raise exception 'Missing test profiles'; end if;
  update auth.users set last_sign_in_at=now() where id in (a,g);
  if not exists (select from public.profiles where id=a and role='ADMIN')
    or not exists (select from public.profiles where id=g and role='GUEST')
    then raise exception 'Unexpected role after login'; end if;
  insert into auth.users(id,email,invited_at) values(u,u::text||'@example.invalid',now());
  if not exists (select from public.profiles where id=u and role='GUEST')
    then raise exception 'Missing guest'; end if;
  begin
    update public.profiles set role='ADMIN' where id=u;
    raise exception 'Unauthorized promotion';
  exception when others then
    if sqlerrm not like 'Ruolo non coerente%' then raise; end if;
  end;
end $$;
select 'ok' as login_checks;
rollback;
