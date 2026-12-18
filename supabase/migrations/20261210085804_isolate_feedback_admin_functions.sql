-- Keep the role-checked privileged operations outside the exposed API schema.
begin;

create schema if not exists feedback_private;
revoke all on schema feedback_private from public, anon, authenticated;
grant usage on schema feedback_private to authenticated;

alter function public.list_app_feedback_admin() set schema feedback_private;
alter function public.update_app_feedback_admin(uuid, text, text) set schema feedback_private;
alter function public.delete_app_feedback_admin(uuid) set schema feedback_private;

create function public.list_app_feedback_admin()
returns setof public.app_feedback
language sql stable security invoker set search_path = ''
as $$ select * from feedback_private.list_app_feedback_admin() $$;

create function public.update_app_feedback_admin(feedback_id uuid, new_status text, new_notes text default null)
returns void
language sql security invoker set search_path = ''
as $$ select feedback_private.update_app_feedback_admin(feedback_id, new_status, new_notes) $$;

create function public.delete_app_feedback_admin(feedback_id uuid)
returns void
language sql security invoker set search_path = ''
as $$ select feedback_private.delete_app_feedback_admin(feedback_id) $$;

revoke all on function public.list_app_feedback_admin() from public, anon, authenticated;
revoke all on function public.update_app_feedback_admin(uuid, text, text) from public, anon, authenticated;
revoke all on function public.delete_app_feedback_admin(uuid) from public, anon, authenticated;
grant execute on function public.list_app_feedback_admin() to authenticated;
grant execute on function public.update_app_feedback_admin(uuid, text, text) to authenticated;
grant execute on function public.delete_app_feedback_admin(uuid) to authenticated;

commit;
