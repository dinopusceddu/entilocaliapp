-- Retire the pre-2.4 API only after verifying the historical import.
-- Keep the source rows and internal notes in the private schema.
do $retire$
declare
  source_table regclass := to_regclass('feedback_private.app_feedback');
  kind "char";
  missing boolean;
begin
  select relkind into kind from pg_class where oid = to_regclass('public.app_feedback');
  if kind = 'r' and source_table is null then
    source_table := 'public.app_feedback'::regclass;
  elsif kind is distinct from 'v' or source_table is null then
    raise exception 'Unexpected legacy feedback layout';
  end if;
  execute format($check$
    select exists (
      select from %s f left join fl24.tickets t on t.id=f.id
      where t.id is null or t.owner_id is distinct from f.user_id
         or (nullif(f.admin_notes,'') is not null and not exists (
           select from fl24.feedback_events e
           where e.ticket=f.id and e.private and e.body=f.admin_notes
         ))
    )
  $check$, source_table) into missing;
  if missing then raise exception 'Feedback import incomplete'; end if;
end
$retire$;

drop function if exists public.list_app_feedback_admin();
drop function if exists public.update_app_feedback_admin(uuid,text,text);
drop function if exists public.delete_app_feedback_admin(uuid);
drop function if exists feedback_private.list_app_feedback_admin();
drop function if exists feedback_private.update_app_feedback_admin(uuid,text,text);
drop function if exists feedback_private.delete_app_feedback_admin(uuid);

do $layout$
begin
  if to_regclass('feedback_private.app_feedback') is null then
    alter table public.app_feedback set schema feedback_private;
  else
    drop view public.app_feedback restrict;
  end if;
end
$layout$;
drop function if exists feedback_private.write_feedback_view();
revoke all on schema feedback_private from public, anon, authenticated;
revoke all on table feedback_private.app_feedback from public, anon, authenticated;
alter table feedback_private.app_feedback enable row level security;
notify pgrst, 'reload schema';
