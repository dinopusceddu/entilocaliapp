-- Isolated PostgreSQL cluster only. Reconstruct the verified catalog.
create role anon;
create role authenticated;
create role service_role bypassrls;
create schema auth;
grant usage on schema auth to anon, authenticated, service_role;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable set search_path = '' as $$
  select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid
$$;
create table public.profiles(id uuid primary key references auth.users(id), role text not null);
create function public.is_admin() returns boolean language sql stable security definer
  set search_path = '' as $$
  select exists (select from public.profiles where id=auth.uid() and upper(role)='ADMIN')
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated, service_role;

create table public.app_feedback (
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
alter table public.app_feedback enable row level security;
grant select,insert,update,delete on public.app_feedback to authenticated,service_role;
create policy b1_feedback_select on public.app_feedback for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy b1_feedback_insert on public.app_feedback for insert to authenticated
  with check (user_id = auth.uid() and status = 'OPEN' and admin_notes is null);
create policy b1_feedback_update_admin on public.app_feedback for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy b1_feedback_delete on public.app_feedback for delete to authenticated
  using (public.is_admin() or (user_id = auth.uid() and status = 'OPEN'));
