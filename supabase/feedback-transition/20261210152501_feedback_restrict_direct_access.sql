-- Phase 2. Run after the candidate takes traffic and old tabs have reloaded.
begin;
set local lock_timeout = '5s';

do $$
begin
  if to_regclass('feedback_private.app_feedback') is null
    or (select relkind from pg_class where oid = to_regclass('public.app_feedback')) is distinct from 'v'
    or to_regprocedure('feedback_private.write_feedback_view()') is null
    or not has_column_privilege('authenticated', 'public.app_feedback', 'admin_notes', 'UPDATE')
  then
    raise exception 'Feedback compatibility phase missing';
  end if;
end
$$;

revoke select on public.app_feedback from authenticated;
revoke update (status, admin_notes) on public.app_feedback from authenticated;
grant select (id, created_at, user_id, user_name, type, title, description, status)
  on public.app_feedback to authenticated;

notify pgrst, 'reload schema';
commit;
