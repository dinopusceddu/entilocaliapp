-- Phase 1. Apply only to the verified pre-Feedback production catalog.
-- This transition replaces the two previously proposed migration files.
begin;
set local lock_timeout = '5s';

do $$
begin
  if to_regclass('public.app_feedback') is null
    or not exists (
      select from pg_class where oid = 'public.app_feedback'::regclass
        and relkind = 'r' and relowner = 'postgres'::regrole and relrowsecurity
    )
    or (select array_agg(policyname::text order by policyname) from pg_policies
        where schemaname = 'public' and tablename = 'app_feedback')
      is distinct from array['b1_feedback_delete','b1_feedback_insert','b1_feedback_select','b1_feedback_update_admin']
    or to_regnamespace('feedback_private') is not null
    or to_regprocedure('public.list_app_feedback_admin()') is not null
    or to_regprocedure('public.update_app_feedback_admin(uuid,text,text)') is not null
    or to_regprocedure('public.delete_app_feedback_admin(uuid)') is not null
  then
    raise exception 'Unexpected Feedback catalog: verify target before applying';
  end if;
end
$$;

create schema feedback_private;
revoke all on schema feedback_private from public, anon, authenticated, service_role;
grant usage on schema feedback_private to authenticated;

-- Move the existing relation, retaining its data, constraints, and identity.
alter table public.app_feedback set schema feedback_private;
revoke all on feedback_private.app_feedback from public, anon, authenticated, service_role;
revoke all (id, created_at, user_id, user_name, type, title, description, status, admin_notes)
  on feedback_private.app_feedback from public, anon, authenticated, service_role;

create function feedback_private.list_app_feedback_admin()
returns setof feedback_private.app_feedback
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or public.is_admin() is distinct from true then
    raise insufficient_privilege using message = 'Accesso riservato agli amministratori';
  end if;
  return query select f.* from feedback_private.app_feedback f order by f.created_at desc, f.id;
end
$$;

create function feedback_private.update_app_feedback_admin(feedback_id uuid, new_status text, new_notes text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or public.is_admin() is distinct from true then
    raise insufficient_privilege using message = 'Accesso riservato agli amministratori';
  end if;
  if new_status is null or new_status not in ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED') then
    raise invalid_parameter_value using message = 'Stato della segnalazione non valido';
  end if;
  update feedback_private.app_feedback set status = new_status, admin_notes = new_notes where id = feedback_id;
  if not found then
    raise no_data_found using message = 'Segnalazione non trovata';
  end if;
end
$$;

create function feedback_private.delete_app_feedback_admin(feedback_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or public.is_admin() is distinct from true then
    raise insufficient_privilege using message = 'Accesso riservato agli amministratori';
  end if;
  delete from feedback_private.app_feedback where id = feedback_id;
  if not found then
    raise no_data_found using message = 'Segnalazione non trovata';
  end if;
end
$$;

create function public.list_app_feedback_admin()
returns setof feedback_private.app_feedback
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

revoke all on function
  public.list_app_feedback_admin(), public.update_app_feedback_admin(uuid,text,text),
  public.delete_app_feedback_admin(uuid), feedback_private.list_app_feedback_admin(),
  feedback_private.update_app_feedback_admin(uuid,text,text), feedback_private.delete_app_feedback_admin(uuid)
  from public, anon, authenticated, service_role;
grant execute on function
  public.list_app_feedback_admin(), public.update_app_feedback_admin(uuid,text,text),
  public.delete_app_feedback_admin(uuid), feedback_private.list_app_feedback_admin(),
  feedback_private.update_app_feedback_admin(uuid,text,text), feedback_private.delete_app_feedback_admin(uuid)
  to authenticated;

-- Both clients keep using this REST resource. The status/notes UPDATE grant
-- explicitly determines whether legacy administrative access is active.
create view public.app_feedback with (security_barrier = true) as
select f.id, f.created_at, f.user_id, f.user_name, f.type, f.title, f.description, f.status,
  case when current_setting('role') = 'service_role'
    or (has_column_privilege('authenticated', 'public.app_feedback', 'admin_notes', 'UPDATE')
      and (select public.is_admin()))
    then f.admin_notes else null::text end as admin_notes
from feedback_private.app_feedback f
where current_setting('role') = 'service_role'
  or f.user_id = (select auth.uid())
  or (has_column_privilege('authenticated', 'public.app_feedback', 'admin_notes', 'UPDATE')
    and (select public.is_admin()));

alter view public.app_feedback alter column id set default gen_random_uuid();
alter view public.app_feedback alter column created_at set default now();
alter view public.app_feedback alter column status set default 'OPEN';

create function feedback_private.write_feedback_view()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  principal uuid := auth.uid();
  is_service boolean := current_setting('role') = 'service_role';
  legacy_admin boolean := principal is not null and public.is_admin() is true
    and has_column_privilege('authenticated', 'public.app_feedback', 'admin_notes', 'UPDATE');
begin
  if tg_op = 'INSERT' then
    if not is_service and (principal is null or new.user_id is distinct from principal
      or new.status is distinct from 'OPEN' or new.admin_notes is not null) then
      raise insufficient_privilege using message = 'Inserimento Feedback fuori dal perimetro del segnalante';
    end if;
    insert into feedback_private.app_feedback
      (id, created_at, user_id, user_name, type, title, description, status, admin_notes)
      values (new.id, new.created_at, new.user_id, new.user_name, new.type, new.title,
        new.description, new.status, new.admin_notes);
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if is_service then
      update feedback_private.app_feedback
        set id = new.id, created_at = new.created_at, user_id = new.user_id, user_name = new.user_name,
          type = new.type, title = new.title, description = new.description, status = new.status,
          admin_notes = new.admin_notes where id = old.id;
      if not found then return null; end if;
    elsif legacy_admin then
      perform feedback_private.update_app_feedback_admin(old.id, new.status, new.admin_notes);
    else
      raise insufficient_privilege using message = 'Accesso riservato agli amministratori';
    end if;
    return new;
  end if;

  delete from feedback_private.app_feedback
    where id = old.id and (is_service or legacy_admin or (user_id = principal and status = 'OPEN'));
  if not found then return null; end if;
  return old;
end
$$;

revoke all on function feedback_private.write_feedback_view() from public, anon, authenticated, service_role;
create trigger write_feedback_view instead of insert or update or delete on public.app_feedback
  for each row execute function feedback_private.write_feedback_view();

revoke all on public.app_feedback from public, anon, authenticated, service_role;
grant select, delete on public.app_feedback to authenticated;
grant insert (created_at, user_id, user_name, type, title, description, status),
  update (status, admin_notes) on public.app_feedback to authenticated;
grant select, insert, update, delete on public.app_feedback to service_role;

notify pgrst, 'reload schema';
commit;
