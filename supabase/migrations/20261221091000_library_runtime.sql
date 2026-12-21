-- Installed separately from application data. No job runs until enabled.
begin;
create table public.library_runtime(
 singleton boolean primary key default true check(singleton),
 folder text not null, corpus text not null, sheet_index text not null, register_id text not null,
 endpoint text not null check(endpoint ~ '^https://[a-z0-9]+[.]supabase[.]co/functions/v1/library$'),
 enabled boolean not null default false,
 job_token text not null default replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','')
);
alter table public.library_runtime enable row level security;
revoke all on public.library_runtime from public,anon,authenticated;
grant select on public.library_runtime to service_role;
create function public.library_tick() returns void language plpgsql security invoker set search_path='' as $$
declare cfg public.library_runtime;
begin
 select * into cfg from public.library_runtime where enabled;
 if not found then return; end if;
 perform net.http_post(url:=cfg.endpoint,body:='{"action":"sync"}'::jsonb,
 headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||cfg.job_token),timeout_milliseconds:=120000);
end $$;
revoke all on function public.library_tick() from public,anon,authenticated;
select cron.schedule('library-hourly','7 * * * *','select public.library_tick()');
commit;
