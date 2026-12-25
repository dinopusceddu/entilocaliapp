begin;
do $$
declare u uuid := gen_random_uuid();
begin
  begin
    insert into auth.users(id,email) values(u,u::text||'@example.invalid');
    set constraints all immediate;
    raise exception 'Unexpected signup';
  exception when others then
    if sqlerrm not like 'Richiedere accesso%' then raise; end if;
  end;
  insert into auth.users(id,email) values(u,u::text||'@example.invalid');
  update auth.users set invited_at=now() where id=u;
  set constraints all immediate;
end $$;
select 'ok' as invitation_checks;
rollback;
