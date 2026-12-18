-- Reconstruct the verified published Feedback contract without rewriting existing rows.
-- Admin notes are private, including on the reporter's own record.
begin;

create table if not exists public.app_feedback (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  user_id uuid references auth.users(id),
  user_name text not null,
  type text not null,
  title text not null,
  description text not null,
  status text not null default 'OPEN',
  admin_notes text
);

do $$
begin
  if exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'app_feedback'
      and policyname not in ('b1_feedback_select', 'b1_feedback_insert', 'b1_feedback_update_admin', 'b1_feedback_delete')
  ) then
    raise exception 'Regole Feedback non riconosciute: confrontare lo schema prima di migrare';
  end if;
end;
$$;

alter table public.app_feedback enable row level security;

drop policy if exists b1_feedback_select on public.app_feedback;
create policy b1_feedback_select on public.app_feedback
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists b1_feedback_insert on public.app_feedback;
create policy b1_feedback_insert on public.app_feedback
  for insert to authenticated with check (
    user_id = (select auth.uid()) and status = 'OPEN' and admin_notes is null
  );

drop policy if exists b1_feedback_update_admin on public.app_feedback;
drop policy if exists b1_feedback_delete on public.app_feedback;
create policy b1_feedback_delete on public.app_feedback
  for delete to authenticated using (
    user_id = (select auth.uid()) and status = 'OPEN'
  );

revoke all on public.app_feedback from public, anon, authenticated;
revoke all (admin_notes) on public.app_feedback from public, anon, authenticated;
grant select (id, created_at, user_id, user_name, type, title, description, status),
  insert (created_at, user_id, user_name, type, title, description, status), delete
  on public.app_feedback to authenticated;
grant select, insert, update, delete on public.app_feedback to service_role;

create or replace function public.list_app_feedback_admin()
returns setof public.app_feedback
language plpgsql stable security definer set search_path = ''
as $$
begin
  if public.is_admin() is distinct from true then
    raise insufficient_privilege using message = 'Accesso riservato agli amministratori';
  end if;
  return query select f.* from public.app_feedback f order by f.created_at desc, f.id;
end;
$$;

create or replace function public.update_app_feedback_admin(feedback_id uuid, new_status text, new_notes text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if public.is_admin() is distinct from true then
    raise insufficient_privilege using message = 'Accesso riservato agli amministratori';
  end if;
  if new_status is null or new_status not in ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED') then
    raise invalid_parameter_value using message = 'Stato della segnalazione non valido';
  end if;

  update public.app_feedback set status = new_status, admin_notes = new_notes where id = feedback_id;
  if not found then
    raise no_data_found using message = 'Segnalazione non trovata';
  end if;
end;
$$;

create or replace function public.delete_app_feedback_admin(feedback_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if public.is_admin() is distinct from true then
    raise insufficient_privilege using message = 'Accesso riservato agli amministratori';
  end if;
  delete from public.app_feedback where id = feedback_id;
  if not found then
    raise no_data_found using message = 'Segnalazione non trovata';
  end if;
end;
$$;

revoke all on function public.list_app_feedback_admin() from public, anon, authenticated;
revoke all on function public.update_app_feedback_admin(uuid, text, text) from public, anon, authenticated;
revoke all on function public.delete_app_feedback_admin(uuid) from public, anon, authenticated;
grant execute on function public.list_app_feedback_admin() to authenticated;
grant execute on function public.update_app_feedback_admin(uuid, text, text) to authenticated;
grant execute on function public.delete_app_feedback_admin(uuid) to authenticated;

commit;
