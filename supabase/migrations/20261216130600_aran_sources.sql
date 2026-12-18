-- Registro privato delle fonti osservate. Le assenze non ritirano un parere.
create table public.aran_sources(
 aran_id text primary key, url text not null, last_seen timestamptz not null default now(), history_job bigint
);
alter table public.aran_sources enable row level security;
revoke all on public.aran_sources from anon,authenticated;
grant all on public.aran_sources to service_role;
grant select on public.aran_sources to authenticated;
create policy aran_source_read on public.aran_sources for select to authenticated using(public.get_my_role()='ADMIN');
create function public.aran_missing(job bigint) returns text[] language sql security invoker set search_path='' as $$
 select array(select distinct id from (
   select aran_id as id from public.aran_baseline union select aran_id from public.aran_sources union select aran_id from public.aran_public
 ) ids where id ~ '^[0-9]+$' and not exists(select from public.aran_sources s where s.aran_id=id and s.history_job=job) order by id)
$$;
revoke execute on function public.aran_missing(bigint) from public,anon,authenticated;
grant execute on function public.aran_missing(bigint) to service_role;

