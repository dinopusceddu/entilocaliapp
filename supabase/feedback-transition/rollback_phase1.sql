-- Emergency rollback of phase 1 before the candidate is published.
-- Restores the original Feedback contract, including its legacy visibility.
begin;
set local lock_timeout = '5s';

do $$
begin
  if (select relkind from pg_class where oid = to_regclass('public.app_feedback')) is distinct from 'v'
    or (select relkind from pg_class where oid = to_regclass('feedback_private.app_feedback')) is distinct from 'r'
    or not has_column_privilege('authenticated', 'public.app_feedback', 'admin_notes', 'UPDATE')
    or to_regprocedure('feedback_private.write_feedback_view()') is null
  then
    raise exception 'Expected the active Feedback phase 1 before rollback';
  end if;
end
$$;

drop view public.app_feedback;
drop function feedback_private.write_feedback_view();
drop function public.list_app_feedback_admin(), public.update_app_feedback_admin(uuid,text,text),
  public.delete_app_feedback_admin(uuid);
drop function feedback_private.list_app_feedback_admin(),
  feedback_private.update_app_feedback_admin(uuid,text,text), feedback_private.delete_app_feedback_admin(uuid);
alter table feedback_private.app_feedback set schema public;
grant select, insert, update, delete on public.app_feedback to authenticated, service_role;
drop schema feedback_private;

notify pgrst, 'reload schema';
commit;
