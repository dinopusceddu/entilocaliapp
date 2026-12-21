-- Only the library Edge Function accesses the private contents of these tables.
begin;
create table public.library_catalog (
 section text primary key check (section in ('main','archive')),
 items jsonb not null default '[]', cache jsonb not null default '{}', unmatched jsonb not null default '[]',
 refreshed timestamptz not null default now()
);
create table public.library_edits (
 id text primary key, value jsonb not null, actor uuid not null, updated timestamptz not null default now()
);
create table public.library_permissions (
 id text primary key, value jsonb not null, actor uuid not null, updated timestamptz not null default now()
);
create table public.library_events (
 id bigint generated always as identity primary key, happened timestamptz not null default now(),
 action text not null, actor uuid, detail jsonb not null
);
alter table public.library_catalog enable row level security;
alter table public.library_edits enable row level security;
alter table public.library_permissions enable row level security;
alter table public.library_events enable row level security;
revoke all on public.library_catalog,public.library_edits,public.library_permissions,public.library_events from anon,authenticated,public;
grant select,insert,update on public.library_catalog,public.library_edits,public.library_permissions to service_role;
grant select,insert on public.library_events to service_role;

create function public.library_audit() returns trigger language plpgsql set search_path='' as $$
begin
 insert into public.library_events(action,actor,detail) values(tg_table_name,new.actor,
 jsonb_build_object('id',new.id,'value',new.value-'cover'));
 return new;
end $$;
create trigger library_changes after insert or update on public.library_edits for each row execute function public.library_audit();
create trigger library_decisions after insert or update on public.library_permissions for each row execute function public.library_audit();

-- A sync replaces one complete section at a time. Never delete editorial changes or permissions.
create function public.library_publish(p_section text,p_data jsonb,p_started timestamptz)
returns boolean language plpgsql set search_path='' as $$
begin
 perform pg_advisory_xact_lock(hashtext('library_'||p_section));
 if exists(select from public.library_catalog where section=p_section and refreshed>=p_started) then return false; end if;
 insert into public.library_catalog(section,items,cache,unmatched,refreshed)
 values(p_section,p_data->'items',coalesce(p_data->'cache','{}'),coalesce(p_data->'unmatched','[]'),p_started)
 on conflict(section) do update set items=excluded.items,cache=excluded.cache,unmatched=excluded.unmatched,refreshed=excluded.refreshed;
 if p_section='main' then
 update public.library_edits e set value=e.value||'{"published":true}'
 where e.id like 'doc-%' and coalesce(e.value->>'published','false')='false'
 and length(trim(e.value->>'description'))>0 and e.updated<=p_started
 and exists(select from jsonb_array_elements(p_data->'items') j where j->>'id'=e.id);
 end if;
 return true;
end $$;
revoke all on function public.library_publish(text,jsonb,timestamptz) from public,anon,authenticated;
grant execute on function public.library_publish(text,jsonb,timestamptz) to service_role;
revoke all on function public.library_audit() from public,anon,authenticated;
commit;
